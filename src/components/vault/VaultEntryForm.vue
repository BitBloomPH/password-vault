<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { EntryType, VaultEntry, VaultEntryInput, WifiSecurity } from '@/types/vault'
import {
  DEFAULT_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  generatePassword,
} from '@/services/crypto/passwordGenerator'
import { ENTRY_TYPE_LABELS, WIFI_SECURITY_CHOICES, toEntryFields } from '@/services/vault/entryTypes'
import { describePasswordStrength } from '@/utils/passwordStrength'

const props = defineProps<{
  entry?: VaultEntry | null
}>()

const emit = defineEmits<{
  save: [input: VaultEntryInput, id?: string]
  cancel: []
}>()

const ENTRY_TYPES = Object.keys(ENTRY_TYPE_LABELS) as EntryType[]
const TITLE_LABELS: Record<EntryType, string> = {
  login: 'Name',
  wifi: 'Network name',
  card: 'Label',
  personal: 'Name',
}
const TITLE_PLACEHOLDERS: Record<EntryType, string> = {
  login: 'e.g. GitHub',
  wifi: 'e.g. HomeNetwork',
  card: 'e.g. Everyday Visa',
  personal: 'e.g. Gym locker',
}

// Chosen when adding; fixed when editing so switching can't drop filled-in fields.
const type = ref<EntryType>('login')
// One flat form for every type; submit keeps only the current type's fields.
const form = reactive({
  title: '',
  username: '',
  password: '',
  url: '',
  security: 'WPA2' as WifiSecurity,
  cardholder: '',
  number: '',
  expiry: '',
  cvv: '',
  pin: '',
  notes: '',
})
const hasPassword = computed(() => type.value !== 'card')

const showPassword = ref(false)
const showCardSecrets = ref(false)
const generatorLength = ref(DEFAULT_PASSWORD_LENGTH)
const generatorSymbols = ref(true)
/** The last generated value, so option changes only replace a password we generated. */
const generatedPassword = ref('')
const strength = computed(() => describePasswordStrength(form.password))
const strengthClass = computed(() => {
  if (strength.value?.level === 'strong') return 'text-emerald-700'
  return strength.value?.level === 'fair' ? 'text-amber-700' : 'text-red-600'
})

function generate(): void {
  generatedPassword.value = generatePassword({ length: generatorLength.value, symbols: generatorSymbols.value })
  form.password = generatedPassword.value
}

// Switching type hides any secret shown under the previous type.
watch(type, () => {
  showPassword.value = false
  showCardSecrets.value = false
})

// Moving the slider or switching symbols makes a new password, unless the user typed their own.
watch([generatorLength, generatorSymbols], () => {
  if (generatedPassword.value && form.password === generatedPassword.value) generate()
})

watch(
  () => props.entry,
  (entry) => {
    type.value = entry?.type ?? 'login'
    // Fields the entry's type doesn't have are simply left empty.
    const values = (entry ?? {}) as Partial<Record<keyof typeof form, string>>
    form.title = values.title ?? ''
    form.username = values.username ?? ''
    form.password = values.password ?? ''
    form.url = values.url ?? ''
    form.security = (values.security as WifiSecurity) ?? 'WPA2'
    form.cardholder = values.cardholder ?? ''
    form.number = values.number ?? ''
    form.expiry = values.expiry ?? ''
    form.cvv = values.cvv ?? ''
    form.pin = values.pin ?? ''
    form.notes = values.notes ?? ''
    showPassword.value = false
    showCardSecrets.value = false
    generatedPassword.value = ''
  },
  { immediate: true },
)

function submit(): void {
  if (!form.title.trim()) return
  if (hasPassword.value && !form.password) return
  // Text fields are trimmed; secrets are saved exactly as typed.
  // toEntryFields keeps only the fields of the chosen type.
  const input = toEntryFields({
    type: type.value,
    title: form.title.trim(),
    username: form.username.trim(),
    password: form.password,
    url: form.url.trim(),
    security: form.security,
    cardholder: form.cardholder.trim(),
    number: form.number,
    expiry: form.expiry.trim(),
    cvv: form.cvv,
    pin: form.pin,
    notes: form.notes.trim(),
  } as VaultEntryInput)
  emit('save', input, props.entry?.id)
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <div v-if="!entry">
      <p class="mb-1 block text-sm font-medium text-slate-700">Type</p>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="option in ENTRY_TYPES"
          :key="option"
          type="button"
          class="rounded-xl border px-3 py-2.5 text-sm font-semibold"
          :class="type === option ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-300 bg-white text-slate-700'"
          :aria-pressed="type === option"
          @click="type = option"
        >
          {{ ENTRY_TYPE_LABELS[option] }}
        </button>
      </div>
    </div>
    <p v-else class="text-sm text-slate-500">{{ ENTRY_TYPE_LABELS[type] }}</p>

    <div>
      <label for="entry-title" class="mb-1 block text-sm font-medium text-slate-700">{{ TITLE_LABELS[type] }}</label>
      <input
        id="entry-title"
        v-model="form.title"
        required
        autocomplete="off"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
        :placeholder="TITLE_PLACEHOLDERS[type]"
      />
    </div>

    <div v-if="type === 'login'">
      <label class="mb-1 block text-sm font-medium text-slate-700">Username / email</label>
      <input
        v-model="form.username"
        autocomplete="off"
        autocapitalize="none"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
      />
    </div>

    <div v-if="type === 'wifi'">
      <label for="entry-security" class="mb-1 block text-sm font-medium text-slate-700">Security</label>
      <select
        id="entry-security"
        v-model="form.security"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
      >
        <option v-for="choice in WIFI_SECURITY_CHOICES" :key="choice" :value="choice">{{ choice }}</option>
      </select>
    </div>

    <template v-if="type === 'card'">
      <div>
        <label for="entry-cardholder" class="mb-1 block text-sm font-medium text-slate-700">Name on card</label>
        <input
          id="entry-cardholder"
          v-model="form.cardholder"
          autocomplete="off"
          class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
        />
      </div>
      <div>
        <div class="mb-1 flex items-center justify-between">
          <label for="entry-number" class="block text-sm font-medium text-slate-700">Card number</label>
          <!-- One toggle shows or hides number, CVV and PIN together. They are text inputs masked
               with CSS, not type="password", so Safari doesn't offer to save them to iCloud Keychain. -->
          <button
            type="button"
            class="text-sm font-semibold text-slate-600"
            :aria-pressed="showCardSecrets"
            @click="showCardSecrets = !showCardSecrets"
          >
            {{ showCardSecrets ? 'Hide' : 'Show' }}
          </button>
        </div>
        <input
          id="entry-number"
          v-model="form.number"
          type="text"
          :class="{ masked: !showCardSecrets }"
          autocorrect="off"
          autocapitalize="off"
          inputmode="numeric"
          autocomplete="off"
          spellcheck="false"
          class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono outline-none transition focus:border-slate-500"
        />
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div>
          <label for="entry-expiry" class="mb-1 block text-sm font-medium text-slate-700">Expiry</label>
          <input
            id="entry-expiry"
            v-model="form.expiry"
            inputmode="numeric"
            autocomplete="off"
            placeholder="MM/YY"
            class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono outline-none transition focus:border-slate-500"
          />
        </div>
        <div>
          <label for="entry-cvv" class="mb-1 block text-sm font-medium text-slate-700">CVV</label>
          <input
            id="entry-cvv"
            v-model="form.cvv"
            type="text"
            :class="{ masked: !showCardSecrets }"
            autocorrect="off"
            autocapitalize="off"
            inputmode="numeric"
            autocomplete="off"
            spellcheck="false"
            class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono outline-none transition focus:border-slate-500"
          />
        </div>
        <div>
          <label for="entry-pin" class="mb-1 block text-sm font-medium text-slate-700">PIN</label>
          <input
            id="entry-pin"
            v-model="form.pin"
            type="text"
            :class="{ masked: !showCardSecrets }"
            autocorrect="off"
            autocapitalize="off"
            inputmode="numeric"
            autocomplete="off"
            spellcheck="false"
            class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono outline-none transition focus:border-slate-500"
          />
        </div>
      </div>
    </template>

    <div v-if="hasPassword">
      <label for="entry-password" class="mb-1 block text-sm font-medium text-slate-700">Password</label>
      <div class="flex gap-2">
        <input
          id="entry-password"
          v-model="form.password"
          required
          :type="showPassword ? 'text' : 'password'"
          autocomplete="new-password"
          autocapitalize="none"
          spellcheck="false"
          class="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono outline-none transition focus:border-slate-500"
        />
        <button
          type="button"
          class="rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700"
          :aria-pressed="showPassword"
          @click="showPassword = !showPassword"
        >
          {{ showPassword ? 'Hide' : 'Show' }}
        </button>
      </div>
      <p v-if="strength" class="mt-1 text-xs" :class="strengthClass" data-testid="password-strength">
        {{ strength.label }}
      </p>

      <div class="mt-2 rounded-xl bg-slate-50 p-3">
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            @click="generate"
          >
            Generate
          </button>
          <label for="generator-length" class="text-xs text-slate-600">Length</label>
          <input
            id="generator-length"
            v-model.number="generatorLength"
            type="range"
            :min="MIN_PASSWORD_LENGTH"
            :max="MAX_PASSWORD_LENGTH"
            class="min-w-0 flex-1"
          />
          <span class="w-6 text-right text-xs tabular-nums text-slate-700">{{ generatorLength }}</span>
        </div>
        <label class="mt-2 flex items-center gap-2 text-xs text-slate-600">
          <input v-model="generatorSymbols" type="checkbox" />
          Symbols (!#$%&amp;*+-=?@^_)
        </label>
        <p
          v-if="entry && generatedPassword && form.password === generatedPassword"
          class="mt-2 text-xs leading-5 text-amber-800"
        >
          Saving replaces the stored password.
          {{ type === 'login' ? 'Change it on the website as well.' : type === 'wifi' ? 'Change it on the router as well.' : 'Change it where it is used as well.' }}
        </p>
      </div>
    </div>

    <div v-if="type === 'login'">
      <label class="mb-1 block text-sm font-medium text-slate-700">Website</label>
      <input
        v-model="form.url"
        type="url"
        inputmode="url"
        autocomplete="off"
        autocapitalize="none"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
        placeholder="https://"
      />
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium text-slate-700">Notes</label>
      <!-- Notes often hold secrets: keep cloud spellcheck and autocorrect away from them. -->
      <textarea
        v-model="form.notes"
        rows="3"
        autocorrect="off"
        spellcheck="false"
        class="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
      />
    </div>

    <div class="flex gap-2">
      <button
        type="submit"
        class="flex-1 rounded-xl bg-slate-950 px-4 py-2.5 font-semibold text-white active:scale-[0.99]"
      >
        {{ entry ? 'Save changes' : 'Add entry' }}
      </button>
      <button
        type="button"
        class="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700"
        @click="emit('cancel')"
      >
        Cancel
      </button>
    </div>
  </form>
</template>

<style scoped>
/* Shows dots instead of the typed digits (Safari, Chrome and Firefox support this). */
.masked {
  -webkit-text-security: disc;
}
</style>
