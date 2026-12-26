import type { TreadmillTelemetry } from './ftms';

export const FITSHOW_UUIDS = {
  service: 0xfff0,
  notify: 0xfff1,
  write: 0xfff2,
} as const;

export function xorChecksum(bytes: number[]): number {
  return bytes.reduce((acc, b) => acc ^ b, 0) & 0xff;
}

export function buildFitShowFrame(payload: number[]): Uint8Array {
  const fcs = xorChecksum(payload);
  return new Uint8Array([0x02, ...payload, fcs, 0x03]);
}

/** Poll current running state / telemetry (SYS_STATUS 0x51). */
export function encodeFitShowPollStatus(): Uint8Array {
  return buildFitShowFrame([0x51]);
}

/** Start / Resume treadmill command (0x53 0x09 or 0x53 0x01 depending on revision). */
export function encodeFitShowStart(): Uint8Array {
  return buildFitShowFrame([0x53, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
}

/** Pause / Stop treadmill command (0x53 0x03). */
export function encodeFitShowStop(): Uint8Array {
  return buildFitShowFrame([0x53, 0x03]);
}

/** Set target speed (0.1 km/h, max 16 km/h for M3 safety) and incline (0–12) (0x53 0x02). */
export function encodeFitShowTarget(speedKmh: number, inclinePct: number): Uint8Array {
  const spd = Math.max(10, Math.min(160, Math.round(speedKmh * 10)));
  const inc = Math.max(0, Math.min(12, Math.round(inclinePct)));
  return buildFitShowFrame([0x53, 0x02, spd, inc]);
}

/**
 * Parses common FitShow status notification frames (0x02 ... fcs 0x03) received on 0xFFF1.
 * Status frames (cmd 0x51) typically encode:
 *   [0] 0x02 (STX)
 *   [1] 0x51 (SYS_STATUS)
 *   [2] state (0=idle, 1=end, 2=starting, 3=running, 4=stopping, ...)
 *   [3] speed (0.1 km/h)
 *   [4] incline (%)
 *   [5..6] time (uint16 LE, seconds)
 *   [7..8] distance (uint16 LE, 0.01 km OR 10m = 0.01 km)
 *   [9..10] calories (uint16 LE, kcal or 0.1 kcal depending on fw)
 *   [11..12] steps (optional)
 *   [13] heart rate (optional, bpm)
 */
export function parseFitShowFrame(view: DataView): TreadmillTelemetry | null {
  const len = view.byteLength;
  if (len < 6) return null;
  if (view.getUint8(0) !== 0x02 || view.getUint8(len - 1) !== 0x03) {
    return null;
  }

  // Verify XOR checksum over payload bytes [1 .. len-3]
  const payload: number[] = [];
  for (let i = 1; i < len - 2; i++) {
    payload.push(view.getUint8(i));
  }
  const fcs = view.getUint8(len - 2);
  if (xorChecksum(payload) !== fcs) {
    return null;
  }

  const cmd = payload[0];
  if (cmd !== 0x51) return null;

  const state = payload[1];
  const telemetry: TreadmillTelemetry = { updatedAt: Date.now() };

  // Idle/end frames can be short
  if (state === 0x00 || state === 0x01) {
    telemetry.speedKmh = 0;
    return telemetry;
  }

  // Running / paused / active status frame
  if (payload.length >= 10) {
    telemetry.speedKmh = payload[2] / 10;
    telemetry.inclinePct = payload[3];
    telemetry.elapsedSec = payload[4] | (payload[5] << 8);
    // FitShow encodes distance in 0.01 km units (= 10 m) or 0.001 km depending on revision;
    // standard FitShow v1 uses 0.01 km (10 m/unit) for running frames.
    const distRaw = payload[6] | (payload[7] << 8);
    telemetry.distanceM = distRaw * 10;
    const calRaw = payload[8] | (payload[9] << 8);
    telemetry.totalEnergyKcal = calRaw;
  } else if (payload.length >= 4) {
    telemetry.speedKmh = payload[2] / 10;
    telemetry.inclinePct = payload[3];
  }

  // Optional HR byte when extended frame is sent
  if (payload.length >= 13) {
    const maybeHr = payload[12];
    if (maybeHr >= 40 && maybeHr <= 220) {
      telemetry.heartRateBpm = maybeHr;
    }
  }

  return telemetry;
}
