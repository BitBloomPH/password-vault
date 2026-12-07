<script setup lang="ts">
import { computed, ref } from 'vue'
import { buildEmergencyKit } from '@/utils/emergencyKit'
import { qrMatrix, qrSvgPath } from '@/utils/qrMatrix'
import { renderEmergencyKitPng } from '@/utils/emergencyKitImage'
import { deliverBackupFile } from '@/services/backup/deliverBackupFile'

const props = defineProps<{ recoveryKey: string }>()

// Built in memory only; nothing here is stored.
const kit = computed(() => buildEmergencyKit(props.recoveryKey))
const qr = computed(() => qrMatrix(props.recoveryKey))
const qrPath = computed(() => qrSvgPath(qr.value))
const status = ref('')
const error = ref('')

/** Opens the system print sheet; the page's print styles show only the kit sheet below. */
function printKit(): void {
  error.value = ''
  status.value = ''
  window.print()
}

/** Share sheet on iPhone (Save Image, Print, Save to Files), download elsewhere. */
async function saveImage(): Promise<void> {
  error.value = ''
  status.value = ''
  try {
    const png = await renderEmergencyKitPng(kit.value, qr.value)
    const result = await deliverBackupFile(new File([png], kit.value.fileName, { type: 'image/png' }))
    if (result === 'downloaded') status.value = `Saved ${kit.value.fileName}.`
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Unable to save the image.'
  }
}
</script>

<template>
  <div class="rounded-2xl border border-slate-200 p-4">
    <p class="text-sm font-semibold text-slate-800">Emergency kit</p>
    <p class="mt-1 text-xs leading-5 text-slate-500">
      One page with this key, a QR code and instructions. Print it or save it, and keep it away from this phone.
      An image saved to Photos may sync to iCloud.
    </p>
    <div class="mt-3 flex gap-2">
      <button
        type="button"
        class="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
        @click="printKit"
      >
        Print / Save as PDF
      </button>
      <button
        type="button"
        class="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
        @click="saveImage"
      >
        Save as image
      </button>
    </div>
    <p v-if="status" class="mt-2 text-xs text-emerald-700">{{ status }}</p>
    <p v-if="error" class="mt-2 text-xs text-red-600">{{ error }}</p>

    <!-- Print-only sheet, a direct child of <body> so print styles can hide the app around it. -->
    <Teleport to="body">
      <section class="emergency-kit-print">
        <h1>Local Vault · Emergency kit</h1>
        <p class="made-on">Made on {{ kit.madeOn }}</p>
        <h2>Recovery key</h2>
        <p class="key">{{ kit.groupedKey }}</p>
        <svg
          class="qr"
          :viewBox="`-4 -4 ${qr.length + 8} ${qr.length + 8}`"
          shape-rendering="crispEdges"
          role="img"
          aria-label="QR code of the recovery key"
        >
          <rect x="-4" y="-4" :width="qr.length + 8" :height="qr.length + 8" fill="#fff" />
          <path :d="qrPath" fill="#000" />
        </svg>
        <ol>
          <li v-for="step in kit.instructions" :key="step">{{ step }}</li>
        </ol>
      </section>
    </Teleport>
  </div>
</template>
