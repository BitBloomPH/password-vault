<script setup lang="ts">
import { ref } from 'vue'
import StatusAlert from '@/components/ui/StatusAlert.vue'
import EmergencyKitPanel from '@/components/vault/EmergencyKitPanel.vue'
import { useVaultStore } from '@/stores/vault'
import { recoveryKeysMatch } from '@/utils/recoveryKey'

const emit = defineEmits<{ replaced: []; cancel: [] }>()

const vault = useVaultStore()
/** Same shape as setup: 'key' (shown) → 'confirm' (pasted back + master password). */
const step = ref<'key' | 'confirm'>('key')
// Generated now but only stored once the user has pasted it back and given the master password.
const newKey = ref(vault.newRecoveryKey())
const typedKey = ref('')
const masterPassword = ref('')
const error = ref('')
const copied = ref(false)
const copiedToClipboard = ref(false)

async function copyKey(): Promise<void> {
  try {
    await navigator.clipboard.writeText(newKey.value)
    copiedToClipboard.value = true
    copied.value = true
    window.setTimeout(() => (copied.value = false), 1500)
  } catch {
    error.value = 'Copy failed. Select the key and copy it manually.'
  }
}

async function goToConfirm(): Promise<void> {
  error.value = ''
  typedKey.value = ''
  // As in setup: clear our copy so pasting back proves it was saved elsewhere. Best effort on iOS.
  if (copiedToClipboard.value) {
    await navigator.clipboard.writeText('').catch(() => undefined)
    copiedToClipboard.value = false
  }
  step.value = 'confirm'
}

function showKeyAgain(): void {
  error.value = ''
  step.value = 'key'
}

async function replace(): Promise<void> {
  error.value = ''
  if (!recoveryKeysMatch(newKey.value, typedKey.value)) {
    error.value =
      "That doesn't match the new recovery key. Paste it from where you saved it, or tap \"Show the key again\"."
    return
  }

  try {
    await vault.replaceRecoveryKey(masterPassword.value, newKey.value)
    clear()
    emit('replaced')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to replace the recovery key.'
  }
}

function clear(): void {
  newKey.value = ''
  typedKey.value = ''
  masterPassword.value = ''
}

function cancel(): void {
  clear()
  emit('cancel')
}
</script>

<template>
  <div>
    <template v-if="step === 'key'">
      <p class="text-sm font-medium text-amber-700">Step 1 of 2 · Save this before continuing</p>
      <p class="mt-2 text-sm leading-6 text-slate-600">
        This replaces your current recovery key. Once you finish, only the new key opens this vault. Save it somewhere
        separate from this device, such as a password manager or on paper.
      </p>

      <StatusAlert v-if="error" kind="error" class="mt-4">{{ error }}</StatusAlert>

      <div
        class="mt-4 select-all break-all rounded-2xl border border-amber-200 bg-amber-50 p-4 font-mono text-sm text-amber-950"
        data-testid="new-recovery-key"
      >
        {{ newKey }}
      </div>

      <button
        type="button"
        class="mt-3 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700"
        @click="copyKey"
      >
        {{ copied ? 'Copied' : 'Copy recovery key' }}
      </button>

      <EmergencyKitPanel class="mt-4" :recovery-key="newKey" />

      <div class="mt-4 flex gap-2">
        <button type="button" class="flex-1 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white" @click="goToConfirm">
          I've saved it, next
        </button>
        <button
          type="button"
          class="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700"
          @click="cancel"
        >
          Cancel
        </button>
      </div>
      <p class="mt-3 text-xs leading-5 text-slate-500">Nothing changes until you confirm the key on the next step.</p>
    </template>

    <form v-else class="space-y-4" @submit.prevent="replace">
      <p class="text-sm font-medium text-slate-500">Step 2 of 2</p>
      <p class="text-sm leading-6 text-slate-600">
        Paste the new key from where you saved it, then enter your master password to apply it.
      </p>

      <StatusAlert v-if="error" kind="error">{{ error }}</StatusAlert>

      <div>
        <label for="confirm-new-recovery-key" class="mb-1 block text-sm font-medium text-slate-700">New recovery key</label>
        <input
          id="confirm-new-recovery-key"
          v-model="typedKey"
          type="text"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          required
          class="w-full rounded-xl border border-slate-300 px-3 py-3 font-mono text-sm outline-none focus:border-slate-500"
        />
      </div>

      <div>
        <label for="new-key-master-password" class="mb-1 block text-sm font-medium text-slate-700">Master password</label>
        <input
          id="new-key-master-password"
          v-model="masterPassword"
          type="password"
          autocomplete="current-password"
          required
          class="w-full rounded-xl border border-slate-300 px-3 py-3 outline-none focus:border-slate-500"
        />
      </div>

      <div class="flex gap-2">
        <button
          type="submit"
          :disabled="vault.busy"
          class="flex-1 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          {{ vault.busy ? 'Saving…' : 'Replace recovery key' }}
        </button>
        <button
          type="button"
          class="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700"
          @click="cancel"
        >
          Cancel
        </button>
      </div>

      <button type="button" class="text-sm font-semibold text-slate-700 underline" @click="showKeyAgain">
        Show the key again
      </button>
    </form>
  </div>
</template>
