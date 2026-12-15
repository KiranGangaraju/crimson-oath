import { Equals, IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_POLICY } from '@vellum/shared';
import { IsAccountEmail, IsPersonName, MeetsPasswordPolicy } from '../../common/validators';

export class RegisterDto {
  @IsPersonName('First name')
  firstName!: string;

  @IsPersonName('Last name')
  lastName!: string;

  @IsAccountEmail()
  email!: string;

  /** 12–128 characters with upper- and lowercase letters and a number. */
  @IsString()
  @MeetsPasswordPolicy('email')
  password!: string;

  @IsBoolean()
  @Equals(true, { message: 'You must accept the terms to continue' })
  acceptTerms!: boolean;
}

export class LoginDto {
  @IsAccountEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(PASSWORD_POLICY.maxLength)
  password!: string;
}

export class EmailDto {
  @IsAccountEmail()
  email!: string;
}

export class TokenDto {
  /** Single-use token from the emailed link. Sent in the body, never in the URL. */
  @IsString()
  @MinLength(20)
  @MaxLength(128)
  token!: string;
}

export class ResetPasswordDto extends TokenDto {
  @IsString()
  @MeetsPasswordPolicy()
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(PASSWORD_POLICY.maxLength)
  currentPassword!: string;

  @IsString()
  @MeetsPasswordPolicy()
  newPassword!: string;
}
