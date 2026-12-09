<script setup lang="ts">
import { computed, ref } from 'vue'
import type { VaultEntry } from '@/types/vault'
import { copyAndClearLater } from '@/composables/useClipboardClear'
import { ENTRY_TYPE_LABELS, cardLastFour } from '@/services/vault/entryTypes'

const props = defineProps<{
  entry: VaultEntry
}>()

const emit = defineEmits<{
  edit: [entry: VaultEntry]
  delete: [id: string]
}>()

/** Labels of the secret rows the user has chosen to show; all start hidden. */
const revealed = ref(new Set<string>())
const copied = ref<string | null>(null)

/** The line under the title: something recognisable that is never a secret. */
const subtitle = computed(() => {
  const entry = props.entry
  if (entry.type === 'login') return entry.username
  if (entry.type === 'wifi') return entry.security
  if (entry.type === 'card') {
    const lastFour = cardLastFour(entry.number)
    return lastFour ? `•••• ${lastFour}` : ''
  }
  return ''
})

/** Masked rows with Show/Copy. Empty card fields get no row. */
const secrets = computed(() => {
  const entry = props.entry
  if (entry.type === 'card') {
    return [
      { label: 'card number', value: entry.number },
      { label: 'CVV', value: entry.cvv },
      { label: 'PIN', value: entry.pin },
    ].filter((secret) => secret.value)
  }
  return [{ label: 'password', value: entry.password }]
})

function toggle(label: string): void {
  const next = new Set(revealed.value)
  if (next.has(label)) next.delete(label)
  else next.add(label)
  revealed.value = next
}

/** Copied values are cleared from the clipboard ~30 s later (best effort on iPhone). */
async function copy(value: string, label: string): Promise<void> {
  await copyAndClearLater(value)
  copied.value = label
  window.setTimeout(() => {
    copied.value = null
  }, 1200)
}

function remove(): void {
  if (window.confirm(`Delete ${props.entry.title}? This cannot be undone.`)) {
    emit('delete', props.entry.id)
  }
}
</script>

<template>
  <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h3 class="truncate font-semibold text-slate-950">{{ entry.title }}</h3>
        <p class="truncate text-sm text-slate-500">
          <span class="text-xs font-medium uppercase tracking-wide text-slate-400">{{ ENTRY_TYPE_LABELS[entry.type] }}</span>
          <template v-if="subtitle"> · {{ subtitle }}</template>
        </p>
      </div>
      <button v-if="!entry.unsupported" class="text-sm font-medium text-slate-500" @click="emit('edit', entry)">Edit</button>
    </div>
    <p v-if="entry.unsupported" class="mt-2 text-xs leading-5 text-amber-800">
      Saved by a newer version of the app. Update the app to see all of its details and edit it.
    </p>

    <div v-if="secrets.length" class="mt-4 space-y-2 rounded-xl bg-slate-50 p-3">
      <div v-for="secret in secrets" :key="secret.label" class="flex items-center gap-2">
        <span v-if="entry.type === 'card'" class="w-20 shrink-0 text-xs text-slate-500">{{ secret.label }}</span>
        <code class="min-w-0 flex-1 truncate text-sm text-slate-700">
          {{ revealed.has(secret.label) ? secret.value : '••••••••••••' }}
        </code>
        <!-- Card rows say which field they are for ("Show CVV"), so a screen reader can tell
             the three rows apart. Login rows keep the plain "Show"/"Copy" names. -->
        <button
          class="text-xs font-semibold text-slate-600"
          :aria-label="entry.type === 'card' ? `${revealed.has(secret.label) ? 'Hide' : 'Show'} ${secret.label}` : undefined"
          @click="toggle(secret.label)"
        >
          {{ revealed.has(secret.label) ? 'Hide' : 'Show' }}
        </button>
        <button
          class="text-xs font-semibold text-slate-600"
          :aria-label="entry.type === 'card' ? `${copied === secret.label ? 'Copied' : 'Copy'} ${secret.label}` : undefined"
          @click="copy(secret.value, secret.label)"
        >
          {{ copied === secret.label ? 'Copied' : 'Copy' }}
        </button>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-2">
      <template v-if="entry.type === 'login'">
        <button
          v-if="entry.username"
          class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600"
          @click="copy(entry.username, 'username')"
        >
          {{ copied === 'username' ? 'Copied username' : 'Copy username' }}
        </button>
        <a
          v-if="entry.url"
          :href="entry.url"
          target="_blank"
          rel="noreferrer"
          class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600"
        >
          Open site
        </a>
      </template>
      <button
        v-if="entry.type === 'card' && entry.expiry"
        class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600"
        @click="copy(entry.expiry, 'expiry')"
      >
        {{ copied === 'expiry' ? 'Copied expiry' : `Expiry ${entry.expiry} · Copy` }}
      </button>
      <button
        class="ml-auto rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600"
        @click="remove"
      >
        Delete
      </button>
    </div>
  </article>
</template>
