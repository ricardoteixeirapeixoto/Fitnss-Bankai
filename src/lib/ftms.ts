export const FTMS_UUIDS = {
  service: 0x1826,
  treadmillData: 0x2acd,
  feature: 0x2acc,
  controlPoint: 0x2ad9,
  status: 0x2ada,
  heartRateService: 0x180d,
  heartRateMeasurement: 0x2a37,
} as const;

export interface TreadmillTelemetry {
  speedKmh?: number;
  avgSpeedKmh?: number;
  distanceM?: number;
  inclinePct?: number;
  rampAngleDeg?: number;
  positiveElevationM?: number;
  negativeElevationM?: number;
  totalEnergyKcal?: number;
  heartRateBpm?: number;
  elapsedSec?: number;
  remainingSec?: number;
  powerWatts?: number;
  updatedAt: number;
}

export type ControlOpCode =
  | 0x00 // Request Control
  | 0x01 // Reset
  | 0x02 // Set Target Speed
  | 0x03 // Set Target Inclination
  | 0x07 // Start or Resume
  | 0x08; // Stop or Pause

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

/**
 * Parses Bluetooth SIG FTMS Treadmill Data characteristic (UUID 0x2ACD).
 * Note: Bit 0 ("More Data") is inverted — when bit 0 is 0, instantaneous speed is present.
 */
export function parseTreadmillData(view: DataView): TreadmillTelemetry {
  const result: TreadmillTelemetry = { updatedAt: Date.now() };
  if (view.byteLength < 2) return result;

  const flags = view.getUint16(0, true);
  let offset = 2;

  // Bit 0 === 0 -> Instantaneous Speed (uint16, 0.01 km/h)
  if ((flags & 0x0001) === 0 && offset + 2 <= view.byteLength) {
    result.speedKmh = Math.round(view.getUint16(offset, true)) / 100;
    offset += 2;
  }

  // Bit 1 -> Average Speed (uint16, 0.01 km/h)
  if ((flags & 0x0002) !== 0 && offset + 2 <= view.byteLength) {
    result.avgSpeedKmh = Math.round(view.getUint16(offset, true)) / 100;
    offset += 2;
  }

  // Bit 2 -> Total Distance (uint24, 1 m)
  if ((flags & 0x0004) !== 0 && offset + 3 <= view.byteLength) {
    const b0 = view.getUint8(offset);
    const b1 = view.getUint8(offset + 1);
    const b2 = view.getUint8(offset + 2);
    result.distanceM = b0 | (b1 << 8) | (b2 << 16);
    offset += 3;
  }

  // Bit 3 -> Inclination (sint16, 0.1 %) + Ramp Angle Setting (sint16, 0.1 deg)
  if ((flags & 0x0008) !== 0 && offset + 4 <= view.byteLength) {
    result.inclinePct = view.getInt16(offset, true) / 10;
    result.rampAngleDeg = view.getInt16(offset + 2, true) / 10;
    offset += 4;
  }

  // Bit 4 -> Elevation Gain: Positive (uint16, 0.1 m) + Negative (uint16, 0.1 m)
  if ((flags & 0x0010) !== 0 && offset + 4 <= view.byteLength) {
    result.positiveElevationM = view.getUint16(offset, true) / 10;
    result.negativeElevationM = view.getUint16(offset + 2, true) / 10;
    offset += 4;
  }

  // Bit 5 -> Instantaneous Pace (uint8)
  if ((flags & 0x0020) !== 0 && offset + 1 <= view.byteLength) {
    offset += 1;
  }

  // Bit 6 -> Average Pace (uint8)
  if ((flags & 0x0040) !== 0 && offset + 1 <= view.byteLength) {
    offset += 1;
  }

  // Bit 7 -> Expended Energy: Total (uint16 kcal), Per Hour (uint16), Per Min (uint8)
  if ((flags & 0x0080) !== 0 && offset + 5 <= view.byteLength) {
    const kcal = view.getUint16(offset, true);
    if (kcal !== 0xffff) {
      result.totalEnergyKcal = kcal;
    }
    offset += 5;
  }

  // Bit 8 -> Heart Rate (uint8, bpm)
  if ((flags & 0x0100) !== 0 && offset + 1 <= view.byteLength) {
    const hr = view.getUint8(offset);
    if (hr > 0 && hr < 250) {
      result.heartRateBpm = hr;
    }
    offset += 1;
  }

  // Bit 9 -> Metabolic Equivalent (uint8, 0.1 MET)
  if ((flags & 0x0200) !== 0 && offset + 1 <= view.byteLength) {
    offset += 1;
  }

  // Bit 10 -> Elapsed Time (uint16, s)
  if ((flags & 0x0400) !== 0 && offset + 2 <= view.byteLength) {
    result.elapsedSec = view.getUint16(offset, true);
    offset += 2;
  }

  // Bit 11 -> Remaining Time (uint16, s)
  if ((flags & 0x0800) !== 0 && offset + 2 <= view.byteLength) {
    result.remainingSec = view.getUint16(offset, true);
    offset += 2;
  }

  // Bit 12 -> Force on Belt (sint16) + Power Output (sint16)
  if ((flags & 0x1000) !== 0 && offset + 4 <= view.byteLength) {
    result.powerWatts = view.getInt16(offset + 2, true);
    offset += 4;
  }

  return result;
}

/**
 * Parses standard Bluetooth Heart Rate Measurement (UUID 0x2A37).
 */
export function parseHeartRateMeasurement(view: DataView): number | undefined {
  if (view.byteLength < 2) return undefined;
  const flags = view.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  if (is16Bit && view.byteLength >= 3) {
    return view.getUint16(1, true);
  }
  return view.getUint8(1);
}

/**
 * Encodes FTMS Control Point commands (UUID 0x2AD9).
 */
export function encodeRequestControl(): Uint8Array {
  return new Uint8Array([0x00]);
}

export function encodeSetTargetSpeed(speedKmh: number): Uint8Array {
  const clamped = Math.max(1.0, Math.min(16.0, speedKmh));
  const raw = Math.round(clamped * 100); // 0.01 km/h resolution
  const buf = new ArrayBuffer(3);
  const view = new DataView(buf);
  view.setUint8(0, 0x02);
  view.setUint16(1, raw, true);
  return new Uint8Array(buf);
}

export function encodeSetTargetIncline(inclinePct: number): Uint8Array {
  const clamped = Math.max(0, Math.min(12, inclinePct));
  const raw = Math.round(clamped * 10); // 0.1 % resolution
  const buf = new ArrayBuffer(3);
  const view = new DataView(buf);
  view.setUint8(0, 0x03);
  view.setInt16(1, raw, true);
  return new Uint8Array(buf);
}

export function encodeStartOrResume(): Uint8Array {
  return new Uint8Array([0x07]);
}

export function encodeStopOrPause(mode: 'stop' | 'pause'): Uint8Array {
  return new Uint8Array([0x08, mode === 'pause' ? 0x02 : 0x01]);
}
