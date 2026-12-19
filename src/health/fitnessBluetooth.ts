// Bluetooth SIG Fitness Machine Service 1.0 and Heart Rate Service.
// Only subscribe to data characteristics. Never access the control point.
export const sensors = {
  "Indoor bike": 0x2ad2,
  Treadmill: 0x2acd,
  Rower: 0x2ad1,
  "Heart rate monitor": 0x2a37,
} as const;
export type Sensor = keyof typeof sensors;
export type Reading = {
  speed?: number;
  cadence?: number;
  distance?: number;
  watts?: number;
  bpm?: number;
};

export function decode(sensor: Sensor, data: DataView): Reading | undefined {
  let pos = 0;
  const byte = () => data.getUint8(pos++);
  function word(signed = false) {
    const v = signed ? data.getInt16(pos, true) : data.getUint16(pos, true);
    pos += 2;
    return v;
  }
  const out: Reading = {};
  try {
    if (sensor === "Heart rate monitor") {
      const flags = byte();
      if ((flags & 6) === 4) return; // Contact supported, no contact.
      out.bpm = flags & 1 ? word() : byte();
    } else {
      const flags = word();
      const has = (bit: number) => !!(flags & (1 << bit));
      function skip(bit: number, n: number) {
        if (has(bit)) pos += n;
      }
      function distance() {
        out.distance = word() + byte() * 65536;
      }
      if (sensor === "Rower") {
        if (!has(0)) {
          out.cadence = byte() / 2;
          pos += 2;
        }
        skip(1, 1);
        if (has(2)) distance();
        skip(3, 2);
        skip(4, 2);
        if (has(5)) out.watts = word(true);
        skip(6, 2);
        skip(7, 2);
        skip(8, 5);
        if (has(9)) out.bpm = byte();
      } else {
        if (!has(0)) out.speed = word() / 100;
        skip(1, 2);
        if (sensor === "Indoor bike") {
          if (has(2)) out.cadence = word() / 2;
          skip(3, 2);
          if (has(4)) distance();
          skip(5, 2);
          if (has(6)) out.watts = word(true);
          skip(7, 2);
          skip(8, 5);
          if (has(9)) out.bpm = byte();
        } else {
          if (has(2)) distance();
          skip(3, 4);
          skip(4, 4);
          skip(5, 1);
          skip(6, 1);
          skip(7, 5);
          if (has(8)) out.bpm = byte();
        }
      }
    }
    if (pos > data.byteLength) return;
    if (out.bpm != null && (out.bpm < 20 || out.bpm > 250)) delete out.bpm;
    if (out.watts != null && (out.watts < 0 || out.watts > 4000))
      delete out.watts;
    if (out.speed != null && out.speed > 150) delete out.speed;
    if (out.cadence != null && out.cadence > 300) delete out.cadence;
    if (out.distance === 0xffffff) delete out.distance;
    if (Object.keys(out).length) return out;
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
  }
}

// Device odometers may start above zero. Keep only this recording's delta.
export function accumulator() {
  let previous: number | undefined, metres: number | undefined;
  let pulse = 0,
    pulses = 0,
    power = 0,
    powers = 0;
  return {
    add(r: Reading) {
      if (r.bpm != null) {
        pulse += r.bpm;
        pulses++;
      }
      if (r.watts != null) {
        power += r.watts;
        powers++;
      }
      if (r.distance != null) {
        if (previous != null && r.distance >= previous)
          metres = (metres ?? 0) + r.distance - previous;
        previous = r.distance;
      }
    },
    summary() {
      return {
        ...(metres != null && { metres }),
        ...(pulses > 0 && { bpm: Math.round(pulse / pulses) }),
        ...(powers > 0 && { watts: Math.round(power / powers) }),
      };
    },
  };
}

export async function subscribe(
  sensor: Sensor,
  signal: AbortSignal,
  onData: (r: Reading) => void,
  onDisconnect: () => void,
) {
  const service = sensor === "Heart rate monitor" ? 0x180d : 0x1826;
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [service] }],
  });
  signal.throwIfAborted();
  const gatt = device.gatt;
  if (!gatt) throw Error("Missing Bluetooth service");
  let stream: BluetoothRemoteGATTCharacteristic | undefined;
  function receive() {
    if (stream?.value && !signal.aborted) {
      const reading = decode(sensor, stream.value);
      if (reading) onData(reading);
    }
  }
  function close() {
    device.removeEventListener("gattserverdisconnected", gone);
    stream?.removeEventListener("characteristicvaluechanged", receive);
    signal.removeEventListener("abort", close);
    if (gatt?.connected) gatt.disconnect();
  }
  function gone() {
    close();
    if (!signal.aborted) onDisconnect();
  }
  signal.addEventListener("abort", close, { once: true });
  try {
    const connection = await gatt.connect();
    signal.throwIfAborted();
    device.addEventListener("gattserverdisconnected", gone);
    const primary = await connection.getPrimaryService(service);
    stream = await primary.getCharacteristic(sensors[sensor]);
    signal.throwIfAborted();
    stream.addEventListener("characteristicvaluechanged", receive);
    await stream.startNotifications();
    signal.throwIfAborted();
  } catch (e) {
    close();
    throw e;
  }
}
