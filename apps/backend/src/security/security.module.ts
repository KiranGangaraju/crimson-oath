import { Global, Module } from '@nestjs/common';
import { HandshakeController } from './handshake.controller';
import { PayloadCryptoService } from './payload-crypto.service';

@Global()
@Module({
  controllers: [HandshakeController],
  providers: [PayloadCryptoService],
  exports: [PayloadCryptoService],
})
export class SecurityModule {}
