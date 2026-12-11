<script setup lang="ts">
import { ref } from 'vue'
import StatusAlert from '@/components/ui/StatusAlert.vue'
import PassphraseSuggestion from '@/components/vault/PassphraseSuggestion.vue'
import { useVaultStore } from '@/stores/vault'
import { loadCommonPasswords, masterPasswordProblem } from '@/utils/masterPassword'

const emit = defineEmits<{ changed: []; cancel: [] }>()

const vault = useVaultStore()
void loadCommonPasswords() // for the new password check; see masterPassword.ts
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const error = ref('')
const newPasswordError = ref('')
const confirmPasswordError = ref('')

// Same pattern as setup: errors first appear on blur, then re-check on every keystroke,
// so a clearing error never shifts the button mid-tap on iPhone.
function validateNewPassword(): boolean {
  newPasswordError.value = masterPasswordProblem(newPassword.value)
  if (confirmPassword.value) validateConfirmPassword()
  return !newPasswordError.value
}

function validateConfirmPassword(): boolean {
  confirmPasswordError.value =
    newPassword.value !== confirmPassword.value ? 'The passwords do not match.' : ''
  return !confirmPasswordError.value
}

/** Puts a suggested passphrase in the new password field; the user types it again to confirm. */
function useSuggestion(passphrase: string): void {
  newPassword.value = passphrase
  confirmPassword.value = ''
  newPasswordError.value = ''
  confirmPasswordError.value = ''
}

function clearFields(): void {
  currentPassword.value = ''
  newPassword.value = ''
  confirmPassword.value = ''
}

async function submit(): Promise<void> {
  error.value = ''
  const newValid = validateNewPassword()
  const confirmValid = validateConfirmPassword()
  if (!newValid || !confirmValid) return

  try {
    await vault.changeMasterPassword(currentPassword.value, newPassword.value)
    clearFields()
    emit('changed')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to change the master password.'
  }
}

function cancel(): void {
  clearFields()
  emit('cancel')
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <StatusAlert v-if="error" kind="error">{{ error }}</StatusAlert>

    <div>
      <label for="current-master-password" class="mb-1 block text-sm font-medium text-slate-700">Current master password</label>
      <input
        id="current-master-password"
        v-model="currentPassword"
        type="password"
        autocomplete="current-password"
        required
        class="w-full rounded-xl border border-slate-300 px-3 py-3 outline-none focus:border-slate-500"
      />
    </div>

    <div>
      <label for="new-master-password" class="mb-1 block text-sm font-medium text-slate-700">New master password</label>
      <input
        id="new-master-password"
        v-model="newPassword"
        type="password"
        autocomplete="new-password"
        required
        :aria-invalid="Boolean(newPasswordError)"
        class="w-full rounded-xl border px-3 py-3 outline-none"
        :class="newPasswordError ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-slate-500'"
        @blur="validateNewPassword"
        @input="newPasswordError && validateNewPassword()"
      />
      <p v-if="newPasswordError" class="mt-1 text-sm text-red-600">{{ newPasswordError }}</p>
      <p v-else class="mt-1 text-xs leading-5 text-slate-500">
        At least 12 characters. A few unrelated words is strong and easy to remember.
      </p>
      <PassphraseSuggestion class="mt-3" @suggest="useSuggestion" />
    </div>

    <div>
      <label for="confirm-new-master-password" class="mb-1 block text-sm font-medium text-slate-700">Confirm new master password</label>
      <input
        id="confirm-new-master-password"
        v-model="confirmPassword"
        type="password"
        autocomplete="new-password"
        required
        :aria-invalid="Boolean(confirmPasswordError)"
        class="w-full rounded-xl border px-3 py-3 outline-none"
        :class="confirmPasswordError ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-slate-500'"
        @blur="validateConfirmPassword"
        @input="confirmPasswordError && validateConfirmPassword()"
      />
      <p v-if="confirmPasswordError" class="mt-1 text-sm text-red-600">{{ confirmPasswordError }}</p>
    </div>

    <p class="text-xs leading-5 text-slate-500">
      Your recovery key does not change. Backups you already exported still open with the old
      master password or the recovery key.
    </p>

    <div class="flex gap-2">
      <button
        type="submit"
        :disabled="vault.busy"
        class="flex-1 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-60"
      >
        {{ vault.busy ? 'Changing…' : 'Change password' }}
      </button>
      <button
        type="button"
        class="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700"
        @click="cancel"
      >
        Cancel
      </button>
    </div>
  </form>
</template>
