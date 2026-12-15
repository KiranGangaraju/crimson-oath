import { Body, Controller, HttpCode, HttpStatus, NotFoundException, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, Length } from 'class-validator';
import type { HandshakeResponse } from '@vellum/shared';
import { AppException } from '../common/app.exception';
import { Public, SkipCsrf } from '../common/decorators';
import { AppConfigService } from '../config/app-config.service';
import { PayloadCryptoService, PayloadKeyError } from './payload-crypto.service';

export class HandshakeDto {
  /** Base64url uncompressed P-256 public key (65 bytes). */
  @IsString()
  @Length(87, 88)
  publicKey!: string;
}

@ApiTags('Secure channel')
@Controller('secure')
export class HandshakeController {
  constructor(
    private readonly crypto: PayloadCryptoService,
    private readonly config: AppConfigService,
  ) {}

  @Post('handshake')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Agree an AES-256-GCM payload key via ECDH P-256',
    description:
      'Send `X-Enc-Key: <keyToken>` afterwards; JSON bodies become `{ v, iv, ct }`, queries collapse into `?_e=<iv>.<ct>`, ' +
      'and responses come back sealed with `X-Enc: 1`. Requests without the header stay plain.',
  })
  handshake(@Body() dto: HandshakeDto): HandshakeResponse {
    if (!this.config.payloadEncryption) throw new NotFoundException();
    try {
      return this.crypto.handshake(dto.publicKey);
    } catch (error) {
      if (error instanceof PayloadKeyError) throw AppException.validation([{ field: 'publicKey', message: error.message }]);
      throw error;
    }
  }
}
