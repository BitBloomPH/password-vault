<script setup lang="ts">
import { otherHomeOrigin } from '@/utils/homeOrigin'

// Checked once: the address can't change without a page load.
const home = otherHomeOrigin(window.location.origin, import.meta.env.VITE_HOME_ORIGIN)
const homeLabel = home?.replace(/^https?:\/\//, '')
</script>

<template>
  <div v-if="home" role="note" class="mx-auto mb-4 w-full max-w-3xl px-4 sm:px-6">
    <div class="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm">
      <p class="font-semibold">This isn't the vault's usual address</p>
      <p class="mt-1 leading-5">
        Each web address keeps its own vault. Passwords saved at {{ homeLabel }} don't show here, and anything saved
        here won't show there.
      </p>
      <a :href="home" class="mt-3 inline-block rounded-xl bg-slate-950 px-3 py-2 text-xs font-semibold text-white">
        Go to {{ homeLabel }}
      </a>
    </div>
  </div>
</template>
