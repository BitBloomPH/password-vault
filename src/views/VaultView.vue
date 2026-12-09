<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import VaultEntryCard from '@/components/vault/VaultEntryCard.vue'
import VaultEntryForm from '@/components/vault/VaultEntryForm.vue'
import ChangeMasterPasswordForm from '@/components/vault/ChangeMasterPasswordForm.vue'
import RecoveryKeyCheckForm from '@/components/vault/RecoveryKeyCheckForm.vue'
import NewRecoveryKeyFlow from '@/components/vault/NewRecoveryKeyFlow.vue'
import StatusAlert from '@/components/ui/StatusAlert.vue'
import type { VaultEntry, VaultEntryInput } from '@/types/vault'
import { useVaultStore } from '@/stores/vault'
import { searchableText } from '@/services/vault/entryTypes'
import { countChangesSinceBackup, describeBackupAge, describeUnbackedChanges } from '@/utils/backupAge'
import { AUTO_LOCK_CHOICES, type AutoLockMinutes } from '@/utils/autoLock'
import { describeStorageProtection } from '@/services/storage/persistence'

const vault = useVaultStore()
const router = useRouter()
const editorOpen = ref(false)
const editingEntry = ref<VaultEntry | null>(null)
const error = ref('')
const notice = ref('')
const settingsOpen = ref(false)
/** The recovery key card, opened from the reminder banner or Settings. */
const recoveryTask = ref<'check' | 'new' | null>(null)
const recoveryKeyCheckedOn = computed(() =>
  vault.recoveryKeyVerifiedAt
    ? new Date(vault.recoveryKeyVerifiedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : '',
)
const search = ref('')
const backupAge = computed(() => describeBackupAge(vault.lastBackupAt))
const unbackedChanges = computed(() => countChangesSinceBackup(vault.entries, vault.lastBackupAt))
// Warn when the backup is old, or when it's missing recent changes.
const backupAtRisk = computed(() => backupAge.value.stale || unbackedChanges.value > 0)
// Undefined until the browser answers the keep-storage request made at unlock.
const storageProtection = computed(() =>
  vault.storagePersistence ? describeStorageProtection(vault.storagePersistence) : undefined,
)

const filteredEntries = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return vault.entries
  // searchableText leaves out notes and secrets (passwords, card number, CVV, PIN).
  return vault.entries.filter((entry) =>
    searchableText(entry).some((value) => value.toLowerCase().includes(term)),
  )
})

onMounted(async () => {
  await vault.bootstrap()
  if (!vault.initialized) {
    await router.replace('/setup')
    return
  }
  if (!vault.unlocked) {
    await router.replace('/unlock')
    return
  }
  await vault.refreshRecoveryCheck()
})

function openNew(): void {
  editingEntry.value = null
  editorOpen.value = true
}

function openEdit(entry: VaultEntry): void {
  editingEntry.value = entry
  editorOpen.value = true
}

async function save(input: VaultEntryInput, id?: string): Promise<void> {
  error.value = ''
  try {
    await vault.saveEntry(input, id)
    editorOpen.value = false
    editingEntry.value = null
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to save entry.'
  }
}

async function remove(id: string): Promise<void> {
  await vault.deleteEntry(id)
}


function toggleSettings(): void {
  notice.value = ''
  settingsOpen.value = !settingsOpen.value
}

/** Saved straight away; the new time applies from the next check. */
async function chooseAutoLock(minutes: AutoLockMinutes): Promise<void> {
  error.value = ''
  try {
    await vault.setAutoLockMinutes(minutes)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to save the auto-lock time.'
  }
}

function openRecoveryTask(task: 'check' | 'new'): void {
  notice.value = ''
  error.value = ''
  settingsOpen.value = false
  recoveryTask.value = task
}

/** The check card already showed "confirmed"; Done just closes it. */
function onRecoveryKeyVerified(): void {
  recoveryTask.value = null
}

function onRecoveryKeyReplaced(): void {
  recoveryTask.value = null
  notice.value =
    'New recovery key saved. Your old key no longer opens this vault. Export a new backup so it uses the new key too.'
}

async function remindLater(): Promise<void> {
  error.value = ''
  try {
    await vault.snoozeRecoveryCheck()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to save the reminder.'
  }
}

function onPasswordChanged(): void {
  settingsOpen.value = false
  notice.value = 'Master password changed. Use the new one next time you unlock.'
}

async function exportBackup(): Promise<void> {
  error.value = ''
  notice.value = ''
  try {
    const result = await vault.exportBackup()
    // The app can't see which folder was picked, so say where the file must live:
    // a copy in "On My iPhone" is erased together with the phone.
    if (result !== 'cancelled') {
      notice.value =
        'Backup exported. Keep it off this phone: in the share sheet choose Save to Files → iCloud Drive or Google Drive, or move it to a computer. A copy saved only in "On My iPhone" is lost if the phone is erased or replaced.'
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to export backup.'
  }
}
</script>

<template>
  <section>
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-sm font-medium text-slate-500">{{ vault.entryCount }} saved</p>
        <h2 class="text-2xl font-bold tracking-tight text-slate-950">Passwords</h2>
      </div>
      <div class="flex gap-2">
        <button
          class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
          @click="exportBackup"
        >
          Export backup
        </button>
        <button
          class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
          :aria-expanded="settingsOpen"
          @click="toggleSettings"
        >
          Settings
        </button>
      </div>
    </div>

    <StatusAlert v-if="error" kind="error" class="mt-4">{{ error }}</StatusAlert>
    <StatusAlert v-if="notice" kind="success" class="mt-4">{{ notice }}</StatusAlert>

    <div
      v-if="vault.recoveryCheckDue && !recoveryTask"
      class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <p class="font-semibold">Time to check your recovery key</p>
      <p class="mt-1 leading-6">
        It's been a while since you last confirmed it. It's the only way back in if you forget your master password,
        so make sure you can still find it.
      </p>
      <div class="mt-3 flex gap-2">
        <button class="rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white" @click="openRecoveryTask('check')">
          Check now
        </button>
        <button
          class="rounded-xl border border-amber-300 bg-white px-3 py-2 font-semibold text-amber-950"
          @click="remindLater"
        >
          Remind me later
        </button>
      </div>
    </div>

    <div v-if="recoveryTask" class="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="mb-4 text-lg font-bold text-slate-950">
        {{ recoveryTask === 'check' ? 'Check your recovery key' : 'Create a new recovery key' }}
      </h3>
      <RecoveryKeyCheckForm
        v-if="recoveryTask === 'check'"
        @verified="onRecoveryKeyVerified"
        @lost="openRecoveryTask('new')"
        @cancel="recoveryTask = null"
      />
      <NewRecoveryKeyFlow v-else @replaced="onRecoveryKeyReplaced" @cancel="recoveryTask = null" />
    </div>

    <div v-if="settingsOpen" class="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-lg font-bold text-slate-950">Settings</h3>

      <section class="mt-4">
        <h4 id="auto-lock-label" class="text-sm font-semibold text-slate-800">Auto-lock after</h4>
        <div role="radiogroup" aria-labelledby="auto-lock-label" class="mt-2 grid grid-cols-3 rounded-xl bg-slate-100 p-1">
          <button
            v-for="minutes in AUTO_LOCK_CHOICES"
            :key="minutes"
            type="button"
            role="radio"
            :aria-checked="vault.autoLockMinutes === minutes"
            class="rounded-lg px-3 py-2 text-sm font-semibold"
            :class="vault.autoLockMinutes === minutes ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500'"
            @click="chooseAutoLock(minutes)"
          >
            {{ minutes }} min
          </button>
        </div>
        <p class="mt-1 text-xs leading-5 text-slate-500">
          Counts time without taps or typing, including time spent in another app.
        </p>
      </section>

      <section v-if="storageProtection" class="mt-5 border-t border-slate-200 pt-5">
        <h4 class="text-sm font-semibold text-slate-800">Storage</h4>
        <p class="mt-1 text-sm font-medium" :class="storageProtection.atRisk ? 'text-amber-800' : 'text-slate-700'">
          {{ storageProtection.label }}
        </p>
        <p class="mt-0.5 text-xs leading-5 text-slate-500">{{ storageProtection.detail }}</p>
      </section>

      <section class="mt-5 border-t border-slate-200 pt-5">
        <h4 class="text-sm font-semibold text-slate-800">Recovery key</h4>
        <p v-if="recoveryKeyCheckedOn" class="mt-1 text-xs leading-5 text-slate-500">
          Last confirmed {{ recoveryKeyCheckedOn }}.
        </p>
        <div class="mt-2 flex gap-2">
          <button
            type="button"
            class="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
            @click="openRecoveryTask('check')"
          >
            Check key
          </button>
          <button
            type="button"
            class="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
            @click="openRecoveryTask('new')"
          >
            Create new key
          </button>
        </div>
      </section>

      <section class="mt-5 border-t border-slate-200 pt-5">
        <h4 class="mb-4 text-sm font-semibold text-slate-800">Change master password</h4>
        <ChangeMasterPasswordForm @changed="onPasswordChanged" @cancel="settingsOpen = false" />
      </section>
    </div>

    <!-- Inline card, not a modal: noticeable when the backup is behind, but never blocks the vault. -->
    <div
      v-if="backupAtRisk"
      role="status"
      class="mt-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <div class="min-w-0 flex-1">
        <p class="font-semibold">
          {{ unbackedChanges > 0 ? describeUnbackedChanges(unbackedChanges) : backupAge.label }}
        </p>
        <p class="mt-0.5 text-xs leading-5 text-amber-900">
          <template v-if="unbackedChanges > 0">{{ backupAge.label }}. </template>This vault lives only on this
          device. Removing the app from your Home Screen or clearing Safari website data deletes it.<template
            v-if="storageProtection?.atRisk"
          > The browser may also clear it when the device is low on space.</template>
        </p>
      </div>
      <button
        type="button"
        class="shrink-0 rounded-xl bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
        @click="exportBackup"
      >
        Export now
      </button>
    </div>
    <p v-else class="mt-4 px-3 py-2 text-sm text-slate-500">{{ backupAge.label }}</p>

    <div class="mt-5 flex gap-2">
      <input
        v-model="search"
        type="search"
        autocomplete="off"
        class="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-slate-500"
        placeholder="Search unlocked vault"
      />
      <button class="rounded-xl bg-slate-950 px-4 py-2.5 font-semibold text-white" @click="openNew">+ Add</button>
    </div>

    <div v-if="editorOpen" class="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="mb-4 text-lg font-bold text-slate-950">{{ editingEntry ? 'Edit entry' : 'Add entry' }}</h3>
      <VaultEntryForm
        :entry="editingEntry"
        @save="save"
        @cancel="editorOpen = false; editingEntry = null"
      />
    </div>

    <div v-if="filteredEntries.length" class="mt-5 grid gap-3 sm:grid-cols-2">
      <VaultEntryCard
        v-for="entry in filteredEntries"
        :key="entry.id"
        :entry="entry"
        @edit="openEdit"
        @delete="remove"
      />
    </div>

    <div v-else class="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
      <p class="font-semibold text-slate-800">{{ search ? 'No matching entries' : 'Your vault is empty' }}</p>
      <p class="mt-1 text-sm text-slate-500">{{ search ? 'Try another search.' : 'Add your first entry. It will be encrypted before being stored in IndexedDB.' }}</p>
    </div>
  </section>
</template>
