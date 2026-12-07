<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import { useVaultStore } from '@/stores/vault'
import { useAutoLock } from '@/composables/useAutoLock'
import { clearCopiedNow, useClipboardClear } from '@/composables/useClipboardClear'

const vault = useVaultStore()
const router = useRouter()

useClipboardClear()

// Drop the vault key from memory after inactivity; the unlock screen says why.
useAutoLock(() => {
  void clearCopiedNow() // may be refused without a tap; then the next tap clears it
  vault.lock()
  void router.replace({ path: '/unlock', query: { locked: 'auto' } })
})

onMounted(async () => {
  await vault.bootstrap()

  if (!vault.initialized && router.currentRoute.value.path !== '/setup') {
    await router.replace('/setup')
  }
})
</script>

<template>
  <AppShell>
    <RouterView />
  </AppShell>
</template>
