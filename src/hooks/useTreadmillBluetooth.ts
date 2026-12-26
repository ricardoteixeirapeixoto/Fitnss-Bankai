import { useCallback, useRef, useState } from 'react';
import {
  FITSHOW_UUIDS,
  encodeFitShowPollStatus,
  encodeFitShowStart,
  encodeFitShowStop,
  encodeFitShowTarget,
  parseFitShowFrame,
} from '../lib/fitshow';
import {
  FTMS_UUIDS,
  TreadmillTelemetry,
  encodeRequestControl,
  encodeSetTargetIncline,
  encodeSetTargetSpeed,
  encodeStartOrResume,
  encodeStopOrPause,
  isWebBluetoothSupported,
  parseHeartRateMeasurement,
  parseTreadmillData,
} from '../lib/ftms';

export type BleConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
export type BleProtocol = 'ftms' | 'fitshow' | 'hr-only' | null;

interface BleCharacteristicLike {
  value?: DataView;
  startNotifications: () => Promise<BleCharacteristicLike>;
  addEventListener: (type: string, listener: (e: Event) => void) => void;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  uuid?: string;
  getCharacteristic: (uuid: number | string) => Promise<BleCharacteristicLike>;
}

interface BleServerLike {
  connected: boolean;
  connect: () => Promise<BleServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: number | string) => Promise<BleServiceLike>;
  getPrimaryServices?: () => Promise<BleServiceLike[]>;
}

interface BleDeviceLike {
  id: string;
  name?: string;
  gatt?: BleServerLike;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

interface WebBluetoothNavigator extends Navigator {
  bluetooth?: {
    requestDevice: (options: Record<string, unknown>) => Promise<BleDeviceLike>;
  };
}

export interface TreadmillBluetoothController {
  supported: boolean;
  status: BleConnectionStatus;
  protocol: BleProtocol;
  deviceName: string | null;
  error: string | null;
  discoveredServices: string[];
  hasControl: boolean;
  hasHeartRate: boolean;
  telemetry: TreadmillTelemetry | null;
  connect: (mode?: 'auto' | 'all') => Promise<boolean>;
  disconnect: () => void;
  setTargetSpeed: (speedKmh: number) => Promise<void>;
  setTargetIncline: (inclinePct: number) => Promise<void>;
  sendStart: () => Promise<void>;
  sendPause: () => Promise<void>;
  sendStop: () => Promise<void>;
  clearError: () => void;
}

export function useTreadmillBluetooth(): TreadmillBluetoothController {
  const supported = isWebBluetoothSupported();
  const [status, setStatus] = useState<BleConnectionStatus>('disconnected');
  const [protocol, setProtocol] = useState<BleProtocol>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [discoveredServices, setDiscoveredServices] = useState<string[]>([]);
  const [hasControl, setHasControl] = useState(false);
  const [hasHeartRate, setHasHeartRate] = useState(false);
  const [telemetry, setTelemetry] = useState<TreadmillTelemetry | null>(null);

  const deviceRef = useRef<BleDeviceLike | null>(null);
  const protocolRef = useRef<BleProtocol>(null);
  const controlCharRef = useRef<BleCharacteristicLike | null>(null);
  const controlGrantedRef = useRef(false);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pollTimerRef = useRef<number | null>(null);
  const disconnectHandlerRef = useRef<(() => void) | null>(null);
  const lastTargetRef = useRef<{ speedKmh: number; inclinePct: number }>({
    speedKmh: 5.0,
    inclinePct: 0,
  });

  const writeRaw = useCallback(async (payload: Uint8Array, preferNoResponse = false): Promise<void> => {
    const ch = controlCharRef.current;
    if (!ch) return;

    const run = async () => {
      try {
        const buffer = payload.buffer.slice(
          payload.byteOffset,
          payload.byteOffset + payload.byteLength
        ) as ArrayBuffer;
        if (preferNoResponse && ch.writeValueWithoutResponse) {
          await ch.writeValueWithoutResponse(buffer);
        } else if (ch.writeValueWithResponse) {
          await ch.writeValueWithResponse(buffer);
        } else {
          await ch.writeValue(buffer);
        }
      } catch {
        // Silently swallow unsupported/rejected control writes so telemetry keeps flowing
      }
    };

    writeQueueRef.current = writeQueueRef.current.then(run, run);
    return writeQueueRef.current;
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    stopPolling();
    if (deviceRef.current && disconnectHandlerRef.current) {
      deviceRef.current.removeEventListener('gattserverdisconnected', disconnectHandlerRef.current);
    }
    deviceRef.current = null;
    protocolRef.current = null;
    controlCharRef.current = null;
    controlGrantedRef.current = false;
    disconnectHandlerRef.current = null;
    setProtocol(null);
    setHasControl(false);
    setHasHeartRate(false);
    setDeviceName(null);
    setStatus('disconnected');
  }, [stopPolling]);

  const disconnect = useCallback(() => {
    try {
      deviceRef.current?.gatt?.disconnect();
    } catch {
      // noop
    }
    cleanup();
    setTelemetry(null);
  }, [cleanup]);

  const connect = useCallback(
    async (mode: 'auto' | 'all' = 'auto'): Promise<boolean> => {
      const nav = navigator as WebBluetoothNavigator;
      if (!nav.bluetooth) {
        setError('Web Bluetooth indisponível neste navegador. Use Chrome ou Edge (Android, Windows ou macOS).');
        setStatus('error');
        return false;
      }

      setError(null);
      setDiscoveredServices([]);
      setStatus('connecting');

      try {
        const optionalServices = [
          FTMS_UUIDS.service,
          FITSHOW_UUIDS.service,
          FTMS_UUIDS.heartRateService,
        ];

        const requestOptions =
          mode === 'auto'
            ? {
                filters: [
                  { services: [FTMS_UUIDS.service] },
                  { services: [FITSHOW_UUIDS.service] },
                ],
                optionalServices,
              }
            : {
                acceptAllDevices: true,
                optionalServices,
              };

        const device = await nav.bluetooth.requestDevice(requestOptions);
        if (!device.gatt) {
          throw new Error('Dispositivo sem suporte a GATT.');
        }

        const onDisconnected = () => {
          cleanup();
        };
        disconnectHandlerRef.current = onDisconnected;
        device.addEventListener('gattserverdisconnected', onDisconnected);
        deviceRef.current = device;

        const server = await device.gatt.connect();
        setDeviceName(device.name || 'Esteira Bluetooth');

        // 1) Try standard FTMS (0x1826)
        let activeProtocol: BleProtocol = null;
        try {
          const ftmsService = await server.getPrimaryService(FTMS_UUIDS.service);
          const treadmillDataChar = await ftmsService.getCharacteristic(FTMS_UUIDS.treadmillData);
          treadmillDataChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
            const target = ev.target as unknown as BleCharacteristicLike;
            if (!target.value) return;
            const parsed = parseTreadmillData(target.value);
            if (parsed.speedKmh !== undefined) lastTargetRef.current.speedKmh = parsed.speedKmh;
            if (parsed.inclinePct !== undefined) lastTargetRef.current.inclinePct = parsed.inclinePct;
            setTelemetry((prev) => ({
              ...prev,
              ...parsed,
              heartRateBpm: parsed.heartRateBpm ?? prev?.heartRateBpm,
            }));
          });
          await treadmillDataChar.startNotifications();

          activeProtocol = 'ftms';
          protocolRef.current = 'ftms';
          setProtocol('ftms');

          // Optional Control Point (0x2AD9)
          try {
            const ctrlChar = await ftmsService.getCharacteristic(FTMS_UUIDS.controlPoint);
            controlCharRef.current = ctrlChar;
            try {
              await ctrlChar.startNotifications();
            } catch {
              // Some treadmills omit indication descriptor on 0x2AD9
            }
            ctrlChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
              const target = ev.target as unknown as BleCharacteristicLike;
              if (!target.value || target.value.byteLength < 3) return;
              const op = target.value.getUint8(0);
              const reqOp = target.value.getUint8(1);
              const resultCode = target.value.getUint8(2);
              if (op === 0x80 && reqOp === 0x00 && resultCode === 0x01) {
                controlGrantedRef.current = true;
                setHasControl(true);
              }
            });
            await writeRaw(encodeRequestControl());
            setHasControl(true);
          } catch {
            controlCharRef.current = null;
            setHasControl(false);
          }
        } catch {
          activeProtocol = null;
        }

        // 2) Fallback: FitShow proprietary service (0xFFF0 / 0xFFF1 / 0xFFF2) — common on Northmarch!
        if (!activeProtocol) {
          try {
            const fsService = await server.getPrimaryService(FITSHOW_UUIDS.service);
            const fsNotify = await fsService.getCharacteristic(FITSHOW_UUIDS.notify);
            fsNotify.addEventListener('characteristicvaluechanged', (ev: Event) => {
              const target = ev.target as unknown as BleCharacteristicLike;
              if (!target.value) return;
              const parsed = parseFitShowFrame(target.value);
              if (!parsed) return;
              if (parsed.speedKmh !== undefined) lastTargetRef.current.speedKmh = parsed.speedKmh;
              if (parsed.inclinePct !== undefined) lastTargetRef.current.inclinePct = parsed.inclinePct;
              setTelemetry((prev) => ({
                ...prev,
                ...parsed,
                heartRateBpm: parsed.heartRateBpm ?? prev?.heartRateBpm,
              }));
            });
            await fsNotify.startNotifications();

            try {
              const fsWrite = await fsService.getCharacteristic(FITSHOW_UUIDS.write);
              controlCharRef.current = fsWrite;
              controlGrantedRef.current = true;
              setHasControl(true);

              // Poll status periodically as required by FitShow modules
              await writeRaw(encodeFitShowPollStatus(), true);
              stopPolling();
              pollTimerRef.current = window.setInterval(() => {
                if (protocolRef.current === 'fitshow' && controlCharRef.current) {
                  writeRaw(encodeFitShowPollStatus(), true).catch(() => undefined);
                }
              }, 700);
            } catch {
              controlCharRef.current = null;
              setHasControl(false);
            }

            activeProtocol = 'fitshow';
            protocolRef.current = 'fitshow';
            setProtocol('fitshow');
          } catch {
            activeProtocol = null;
          }
        }

        // 3) Optional Heart Rate Service (0x180D)
        let hrFound = false;
        try {
          const hrService = await server.getPrimaryService(FTMS_UUIDS.heartRateService);
          const hrChar = await hrService.getCharacteristic(FTMS_UUIDS.heartRateMeasurement);
          hrChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
            const target = ev.target as unknown as BleCharacteristicLike;
            if (!target.value) return;
            const bpm = parseHeartRateMeasurement(target.value);
            if (bpm && bpm > 0) {
              setTelemetry((prev) => ({
                ...prev,
                heartRateBpm: bpm,
                updatedAt: Date.now(),
              }));
            }
          });
          await hrChar.startNotifications();
          hrFound = true;
          setHasHeartRate(true);
          if (!activeProtocol) {
            activeProtocol = 'hr-only';
            protocolRef.current = 'hr-only';
            setProtocol('hr-only');
          }
        } catch {
          setHasHeartRate(false);
        }

        if (!activeProtocol && !hrFound) {
          let foundUuids: string[] = [];
          try {
            const svcs = await server.getPrimaryServices?.();
            if (svcs) {
              foundUuids = svcs.map((s) => s.uuid ?? '').filter(Boolean);
            }
          } catch {
            // Browser restricts listing undeclared services
          }
          setDiscoveredServices(foundUuids);
          disconnect();
          setError(
            'Não encontramos os serviços FTMS (0x1826) nem FitShow (0xFFF0) neste dispositivo.'
          );
          setStatus('error');
          return false;
        }

        setStatus('connected');
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (message.toLowerCase().includes('cancel')) {
          setStatus('disconnected');
          return false;
        }
        cleanup();
        setError(message || 'Não foi possível conectar à esteira via Bluetooth.');
        setStatus('error');
        return false;
      }
    },
    [cleanup, disconnect, stopPolling, writeRaw]
  );

  const ensureFtmsControl = useCallback(async () => {
    if (!controlCharRef.current) return false;
    if (protocolRef.current === 'ftms' && !controlGrantedRef.current) {
      await writeRaw(encodeRequestControl());
      controlGrantedRef.current = true;
    }
    return true;
  }, [writeRaw]);

  const setTargetSpeed = useCallback(
    async (speedKmh: number) => {
      lastTargetRef.current.speedKmh = speedKmh;
      if (!(await ensureFtmsControl())) return;
      if (protocolRef.current === 'fitshow') {
        await writeRaw(encodeFitShowTarget(speedKmh, lastTargetRef.current.inclinePct), true);
      } else {
        await writeRaw(encodeSetTargetSpeed(speedKmh));
      }
    },
    [ensureFtmsControl, writeRaw]
  );

  const setTargetIncline = useCallback(
    async (inclinePct: number) => {
      lastTargetRef.current.inclinePct = inclinePct;
      if (!(await ensureFtmsControl())) return;
      if (protocolRef.current === 'fitshow') {
        await writeRaw(encodeFitShowTarget(lastTargetRef.current.speedKmh, inclinePct), true);
      } else {
        await writeRaw(encodeSetTargetIncline(inclinePct));
      }
    },
    [ensureFtmsControl, writeRaw]
  );

  const sendStart = useCallback(async () => {
    if (!(await ensureFtmsControl())) return;
    if (protocolRef.current === 'fitshow') {
      await writeRaw(encodeFitShowStart(), true);
    } else {
      await writeRaw(encodeStartOrResume());
    }
  }, [ensureFtmsControl, writeRaw]);

  const sendPause = useCallback(async () => {
    if (!(await ensureFtmsControl())) return;
    if (protocolRef.current === 'fitshow') {
      await writeRaw(encodeFitShowStop(), true);
    } else {
      await writeRaw(encodeStopOrPause('pause'));
    }
  }, [ensureFtmsControl, writeRaw]);

  const sendStop = useCallback(async () => {
    if (!(await ensureFtmsControl())) return;
    if (protocolRef.current === 'fitshow') {
      await writeRaw(encodeFitShowStop(), true);
    } else {
      await writeRaw(encodeStopOrPause('stop'));
    }
  }, [ensureFtmsControl, writeRaw]);

  return {
    supported,
    status,
    protocol,
    deviceName,
    error,
    discoveredServices,
    hasControl,
    hasHeartRate,
    telemetry,
    connect,
    disconnect,
    setTargetSpeed,
    setTargetIncline,
    sendStart,
    sendPause,
    sendStop,
    clearError: () => setError(null),
  };
}
