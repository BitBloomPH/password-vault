<script setup lang="ts">
import { isIosBrowserTab } from '@/utils/displayMode'

// Checked once: a page can't move between a browser tab and the Home Screen app.
// Chrome and Firefox on iPhone use Safari's engine too, so the wording says "browser", not "Safari".
const visible = isIosBrowserTab()
</script>

<template>
  <div v-if="visible" role="note" class="mx-auto mb-4 w-full max-w-3xl px-4 sm:px-6">
    <div class="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm">
      <p class="font-semibold">You're in a browser tab, not the app</p>
      <p class="mt-1 leading-5">
        Close this tab and open Local Vault from your Home Screen icon. On iPhone, each browser tab keeps a separate
        vault from the app (and from other browsers), and it can be deleted after about a week without a visit. In a
        Private tab, it's deleted as soon as the tab closes.
      </p>
      <p class="mt-2 leading-5">
        No icon yet? Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      </p>
    </div>
  </div>
</template>
