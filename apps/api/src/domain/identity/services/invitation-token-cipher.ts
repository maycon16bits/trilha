export interface InvitationTokenService {
  generateToken(): string;
  hashToken(token: string): string;
}

export interface InvitationTokenCipher {
  encrypt(token: string, invitationId: string): string;
  decrypt(envelope: string, invitationId: string): string | null;
}
