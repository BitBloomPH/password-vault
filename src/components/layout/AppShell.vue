<script setup lang="ts">
import BrowserTabBanner from './BrowserTabBanner.vue'
import OtherAddressBanner from './OtherAddressBanner.vue'
import UpdateBanner from './UpdateBanner.vue'
import { useRouter } from 'vue-router'
import { useVaultStore } from '@/stores/vault'
import { clearCopiedNow } from '@/composables/useClipboardClear'

const vault = useVaultStore()
const router = useRouter()

// In the header so Lock is always in the same corner while the vault is open.
async function lock(): Promise<void> {
  void clearCopiedNow() // first, while iOS still treats this as the user's tap
  vault.lock()
  await router.replace('/unlock')
}

const version = __APP_VERSION__
const builtAt = __APP_BUILT_AT__
const builtLabel = new Date(builtAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
</script>

<template>
  <div class="safe-top safe-bottom min-h-dvh">
    <header class="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Offline-first</p>
        <h1 class="text-lg font-bold text-slate-950">Local Vault</h1>
      </div>
      <button
        v-if="vault.unlocked"
        type="button"
        class="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white"
        @click="lock"
      >
        Lock
      </button>
    </header>

    <OtherAddressBanner />
    <BrowserTabBanner />
    <UpdateBanner />

    <main class="mx-auto w-full max-w-3xl px-4 pb-8 sm:px-6">
      <slot />
    </main>

    <footer class="mx-auto w-full max-w-3xl px-4 pb-6 text-center text-xs text-slate-400 sm:px-6">
      <span :data-build="builtAt">Version {{ version }} · built {{ builtLabel }}</span>
    </footer>
  </div>
</template>
