<script setup lang="ts">
import { ref } from 'vue'
import StatusAlert from '@/components/ui/StatusAlert.vue'
import EmergencyKitPanel from '@/components/vault/EmergencyKitPanel.vue'
import { useVaultStore } from '@/stores/vault'

const emit = defineEmits<{ verified: []; lost: []; cancel: [] }>()

const vault = useVaultStore()
const typedKey = ref('')
const error = ref('')
/** The key just proven correct, kept in memory only so the user can make a kit from it. */
const confirmedKey = ref('')

async function check(): Promise<void> {
  error.value = ''
  try {
    await vault.verifyRecoveryKey(typedKey.value)
    confirmedKey.value = typedKey.value.replace(/\s+/g, '')
    typedKey.value = ''
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to check the recovery key.'
  }
}

function cancel(): void {
  typedKey.value = ''
  emit('cancel')
}

function done(): void {
  confirmedKey.value = ''
  emit('verified')
}
</script>

<template>
  <div v-if="confirmedKey" class="space-y-4">
    <StatusAlert kind="success">Recovery key confirmed. You will be asked again in 90 days.</StatusAlert>
    <p class="text-sm leading-6 text-slate-600">
      No emergency kit yet, or it's out of date? Make one now while the key is here.
    </p>
    <EmergencyKitPanel :recovery-key="confirmedKey" />
    <button type="button" class="w-full rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white" @click="done">
      Done
    </button>
  </div>

  <form v-else class="space-y-4" @submit.prevent="check">
    <p class="text-sm leading-6 text-slate-600">
      Paste or type your recovery key from where you saved it. It is checked on this device and not stored.
    </p>

    <StatusAlert v-if="error" kind="error">{{ error }}</StatusAlert>

    <div>
      <label for="check-recovery-key" class="mb-1 block text-sm font-medium text-slate-700">Recovery key</label>
      <input
        id="check-recovery-key"
        v-model="typedKey"
        type="text"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        required
        class="w-full rounded-xl border border-slate-300 px-3 py-3 font-mono text-sm outline-none focus:border-slate-500"
      />
    </div>

    <div class="flex gap-2">
      <button
        type="submit"
        :disabled="vault.busy || !typedKey.trim()"
        class="flex-1 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-60"
      >
        {{ vault.busy ? 'Checking…' : 'Check key' }}
      </button>
      <button
        type="button"
        class="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700"
        @click="cancel"
      >
        Cancel
      </button>
    </div>

    <button type="button" class="text-sm font-semibold text-slate-700 underline" @click="emit('lost')">
      I can't find it, create a new key
    </button>
  </form>
</template>
