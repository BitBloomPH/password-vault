<script setup lang="ts">
import { ref } from 'vue'
import { generatePassphrase } from '@/services/crypto/passwordGenerator'

/** Emits each new suggestion so the form can put it in its master password field. */
const emit = defineEmits<{
  suggest: [passphrase: string]
}>()

// Shown only after the user asks for one; cleared when this component goes away.
const passphrase = ref('')

async function suggest(): Promise<void> {
  passphrase.value = await generatePassphrase()
  emit('suggest', passphrase.value)
}
</script>

<template>
  <div class="space-y-2">
    <div v-if="passphrase" class="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p class="break-all font-mono text-lg font-semibold text-slate-950">{{ passphrase }}</p>
      <p class="mt-1 text-xs leading-5 text-slate-500">
        Filled in above. Type it again below to confirm, and keep it somewhere safe until you know it by heart.
      </p>
    </div>
    <button
      type="button"
      class="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
      @click="suggest"
    >
      {{ passphrase ? 'Suggest another' : 'Suggest a passphrase' }}
    </button>
  </div>
</template>
