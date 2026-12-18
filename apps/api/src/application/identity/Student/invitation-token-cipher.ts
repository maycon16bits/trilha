export interface InvitationTokenCipher {
  encrypt(token: string, invitationId: string): string;
  decrypt(envelope: string, invitationId: string): string | null;
}
