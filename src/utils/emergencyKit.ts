import { localDateStamp } from './dateStamp'

/** What the printed or saved emergency kit shows. Holds the recovery key, so never store it. */
export interface EmergencyKit {
  /** Exact key, for the QR code. */
  recoveryKey: string
  /** Key in groups of 4, easier to read and copy by hand. */
  groupedKey: string
  madeOn: string
  fileName: string
  instructions: string[]
}

export function groupRecoveryKey(recoveryKey: string): string {
  return recoveryKey.match(/.{1,4}/g)?.join(' ') ?? ''
}

export function buildEmergencyKit(recoveryKey: string, now: Date = new Date()): EmergencyKit {
  return {
    recoveryKey,
    groupedKey: groupRecoveryKey(recoveryKey),
    madeOn: now.toLocaleDateString(undefined, { dateStyle: 'long' }),
    fileName: `local-vault-emergency-kit-${localDateStamp(now)}.png`,
    instructions: [
      'Forgot your master password? Open Local Vault, tap Unlock, then Recovery key. Type this key (spaces do not matter) or scan the QR code with your camera and paste it, then choose a new master password.',
      'On a new phone, install Local Vault, import your .pvault backup, and open it with this key or your master password.',
      'Keep this page private and away from your phone. Anyone with this key and your phone or backup can open your vault.',
      'If you create a new recovery key in the app, this one stops working: make a new kit and destroy this one.',
    ],
  }
}
