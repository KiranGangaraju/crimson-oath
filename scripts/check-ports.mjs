import net from 'node:net';

const ports = [
  { port: 3000, name: 'frontend' },
  { port: 3001, name: 'backend' },
];

const canListen = (port, host) =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (error) => resolve(error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT'));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen({ port, host, exclusive: true });
  });

// Servers may bind IPv6 (::, dual-stack) or IPv4 only; a port is free only if both are available.
const isFree = async (port) => (await canListen(port, '::')) && (await canListen(port, '0.0.0.0'));

const busy = [];
for (const { port, name } of ports) {
  if (!(await isFree(port))) busy.push(`${port} (${name})`);
}

if (busy.length > 0) {
  console.error(
    `\n✖ Port conflict: ${busy.join(', ')} already in use.\n` +
      '  Crimson Oath only runs on 3000 (frontend) and 3001 (backend) and will not switch ports.\n' +
      '  Stop the process using the port, or reuse the already-running server.\n',
  );
  process.exit(1);
}
