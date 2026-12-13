<script setup lang="ts">
import { computed, ref } from "vue";
import type { Locale } from "../i18n";
import flagBr from "../assets/flags/br.svg";
import flagUs from "../assets/flags/us.svg";
import flagEs from "../assets/flags/es.svg";

const props = defineProps<{ locale: Locale }>();
const emit = defineEmits<{ change: [locale: Locale] }>();
const open = ref(false);

const options: { code: Locale; short: string; label: string; aria: string; flag: string }[] = [
  { code: "pt", short: "PT", label: "Português", aria: "Português (Brasil)", flag: flagBr },
  { code: "en", short: "EN", label: "English", aria: "English (United States)", flag: flagUs },
  { code: "es", short: "ES", label: "Español", aria: "Español (España)", flag: flagEs },
];
const current = computed(() => options.find((o) => o.code === props.locale) ?? options[0]);

function choose(code: Locale): void {
  emit("change", code);
  open.value = false;
}
</script>

<template>
  <div class="lang-switch" @keydown.esc="open = false">
    <button
      type="button" class="lang-botao" aria-haspopup="listbox" :aria-expanded="open"
      :aria-label="`Idioma / Language / Idioma: ${current.aria}`" @click="open = !open"
    >
      <img class="lang-flag" :src="current.flag" alt="" aria-hidden="true" width="20" height="15" />
      <span>{{ current.short }}</span>
      <span class="lang-seta" aria-hidden="true">▾</span>
    </button>
    <div v-if="open" class="lang-fundo" aria-hidden="true" @click="open = false" />
    <div v-if="open" class="lang-lista" role="listbox" aria-label="Idioma / Language / Idioma">
      <button
        v-for="option in options" :key="option.code" type="button" role="option"
        :aria-selected="option.code === locale" :aria-label="option.aria" @click="choose(option.code)"
      >
        <img class="lang-flag" :src="option.flag" alt="" aria-hidden="true" width="20" height="15" />
        <span class="lang-nome">{{ option.label }}</span>
        <span class="lang-codigo">{{ option.short }}</span>
        <span v-if="option.code === locale" class="lang-ativo" aria-hidden="true">✓</span>
      </button>
    </div>
  </div>
</template>
