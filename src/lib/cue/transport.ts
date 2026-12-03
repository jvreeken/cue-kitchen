import { UUID, encodeCookwareLink, productFromRevision } from "./protocol";

/**
 * Something that speaks to a cooktop: real Web Bluetooth, or the built-in
 * simulator used by demo mode.
 */
export interface CooktopTransport {
  readonly name: string;
  readonly simulated: boolean;
  onStatus?: (dv: DataView) => void;
  onEvent?: (dv: DataView) => void;
  onDisconnect?: () => void;
  open(): Promise<void>;
  close(): void;
  readStatus(): Promise<DataView>;
  readMode(): Promise<DataView>;
  readLinkedCookware(): Promise<DataView>;
  writeMode(buf: ArrayBuffer): Promise<void>;
  writeCookwareLink(buf: ArrayBuffer): Promise<void>;
  writeCommand(buf: ArrayBuffer): Promise<void>;
}

export interface ScannedCookware {
  id: Uint8Array;
  product: number | null;
  bleName: string;
}

export const bluetoothAvailable = () => typeof navigator !== "undefined" && "bluetooth" in navigator;

/** Web Bluetooth only allows one GATT operation at a time. */
class Queue {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => undefined);
    return next;
  }
}

export class BleCooktop implements CooktopTransport {
  readonly simulated = false;
  onStatus?: (dv: DataView) => void;
  onEvent?: (dv: DataView) => void;
  onDisconnect?: () => void;
  private q = new Queue();
  private ch: Partial<Record<"thermometer" | "mode" | "status" | "events" | "command", BluetoothRemoteGATTCharacteristic>> = {};

  constructor(private device: BluetoothDevice) {
    device.addEventListener("gattserverdisconnected", () => this.onDisconnect?.());
  }

  get name() {
    return this.device.name ?? "Cooktop";
  }
  get id() {
    return this.device.id;
  }

  static async choose(): Promise<BleCooktop> {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [UUID.burnerService] }],
      optionalServices: [UUID.deviceInfo],
    });
    return new BleCooktop(device);
  }

  /** Reconnect to a cooktop Chrome already has permission for, without the chooser. */
  static async remembered(deviceId: string | null): Promise<BleCooktop | null> {
    const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> };
    if (!deviceId || !bt.getDevices) return null;
    const match = (await bt.getDevices()).find((d) => d.id === deviceId);
    return match ? new BleCooktop(match) : null;
  }

  async open() {
    const server = await this.device.gatt!.connect();
    const svc = await server.getPrimaryService(UUID.burnerService);
    const map = { thermometer: UUID.thermometer, mode: UUID.burnerMode, status: UUID.status, events: UUID.events, command: UUID.command } as const;
    for (const [key, uuid] of Object.entries(map) as [keyof typeof map, string][]) {
      this.ch[key] = await svc.getCharacteristic(uuid);
    }
    this.ch.status!.addEventListener("characteristicvaluechanged", (e) => this.onStatus?.((e.target as BluetoothRemoteGATTCharacteristic).value!));
    this.ch.events!.addEventListener("characteristicvaluechanged", (e) => this.onEvent?.((e.target as BluetoothRemoteGATTCharacteristic).value!));
    await this.q.run(() => this.ch.status!.startNotifications());
    await this.q.run(() => this.ch.events!.startNotifications());
  }

  close() {
    this.device.gatt?.disconnect();
  }

  get connected() {
    return !!this.device.gatt?.connected;
  }

  readStatus = () => this.q.run(() => this.ch.status!.readValue());
  readMode = () => this.q.run(() => this.ch.mode!.readValue());
  readLinkedCookware = () => this.q.run(() => this.ch.thermometer!.readValue());
  writeMode = (buf: ArrayBuffer) => this.q.run(() => this.ch.mode!.writeValueWithResponse(buf));
  writeCookwareLink = (buf: ArrayBuffer) => this.q.run(() => this.ch.thermometer!.writeValueWithResponse(buf));
  writeCommand = (buf: ArrayBuffer) => this.q.run(() => this.ch.command!.writeValueWithResponse(buf));
}

/** Ask the user to pick a pan, pot or probe and read its id + product type. */
export async function scanCookware(): Promise<ScannedCookware> {
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [UUID.cookwareAdvertised] }],
    optionalServices: [UUID.cookwareService, UUID.deviceInfo],
  });
  const server = await device.gatt!.connect();
  try {
    const svc = await server.getPrimaryService(UUID.cookwareService);
    const idView = await (await svc.getCharacteristic(UUID.cookwareId)).readValue();
    let product: number | null = null;
    try {
      const info = await server.getPrimaryService(UUID.deviceInfo);
      const rev = new TextDecoder().decode(await (await info.getCharacteristic(UUID.hardwareRevision)).readValue());
      product = productFromRevision(rev);
    } catch {
      /* hardware revision is optional */
    }
    return { id: new Uint8Array(idView.buffer, idView.byteOffset, 6).slice(), product, bleName: device.name ?? "Cookware" };
  } finally {
    // Free the cookware so the cooktop can connect to it.
    server.disconnect();
  }
}

export { encodeCookwareLink };
