// The router's port table (port forwarding). A router reads the port of a packet and nothing else, and each type of client has its own port. So a type of
// client goes to one machine, set by hand: the router cannot share a port out, or know that a machine is busy or off.

export type ClientType = 'everyday' | 'data' | 'web' | 'secure' | 'compute';

export interface ClientPort {
  id: ClientType;
  port: number;
  /** The job classes (levels.ts) its clients send. */
  classes: readonly string[];
}

export const CLIENT_PORTS: readonly ClientPort[] = [
  { id: 'everyday', port: 22, classes: ['cli', 'scan'] },
  { id: 'data', port: 5432, classes: ['db', 'cloud'] },
  { id: 'web', port: 443, classes: ['web'] },
  { id: 'secure', port: 8443, classes: ['secure'] },
  { id: 'compute', port: 9000, classes: ['gpu', 'npu', 'hpc'] },
];

/** The id of the machine each type goes to. A type that is not listed goes to the first machine. */
export type PortTable = Partial<Record<ClientType, number>>;

/** The type of client that sends jobs of this class (a class nobody listed is everyday work). */
export const clientTypeOf = (cls: string): ClientType =>
  CLIENT_PORTS.find((p) => p.classes.includes(cls))?.id ?? 'everyday';
