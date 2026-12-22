<script setup lang="ts">
import { computed, ref } from "vue";
import { Check, ChevronDown } from "lucide-vue-next";
import type { Locale } from "../i18n";
import flagBr from "../assets/flags/br.svg";
import flagUs from "../assets/flags/us.svg";
import flagEs from "../assets/flags/es.svg";

const props = defineProps<{ locale: Locale }>();
const emit = defineEmits<{ change: [locale: Locale] }>();
const open = ref(false);

const options: { code: Locale; short: string; label: string; aria: string; flag: string }[] = [
  { code: "en", short: "EN", label: "English", aria: "English (United States)", flag: flagUs },
  { code: "pt", short: "PT", label: "Português", aria: "Português (Brasil)", flag: flagBr },
  { code: "es", short: "ES", label: "Español", aria: "Español (España)", flag: flagEs },
];
const current = computed(() => options.find((o) => o.code === props.locale) ?? options[0]);

function choose(code: Locale): void {
  emit("change", code);
  open.value = false;
}

function onEsc(event: KeyboardEvent): void {
  if (!open.value) return;
  event.preventDefault();
  open.value = false;
}
</script>

<template>
  <div class="lang-switch" @keydown.esc="onEsc">
    <button
      type="button"
      class="lang-botao"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-label="`Language / Idioma: ${current.aria}`"
      @click.stop="open = !open"
    >
      <img class="lang-flag" :src="current.flag" alt="" aria-hidden="true" width="20" height="15" />
      <span class="lang-codigo-atual">{{ current.short }}</span>
      <ChevronDown :size="13" class="seta" :class="{ aberta: open }" aria-hidden="true" />
    </button>
    <div v-if="open" class="menu-fundo" aria-hidden="true" @click.stop="open = false" />
    <Transition name="origin">
      <div v-if="open" class="lang-lista" role="listbox" aria-label="Language / Idioma" @click.stop>
        <button
          v-for="option in options"
          :key="option.code"
          type="button"
          role="option"
          :aria-selected="option.code === locale"
          :aria-label="option.aria"
          @click="choose(option.code)"
        >
          <img class="lang-flag" :src="option.flag" alt="" aria-hidden="true" width="20" height="15" />
          <span class="lang-nome">{{ option.label }}</span>
          <span class="lang-codigo">{{ option.short }}</span>
          <Check v-if="option.code === locale" :size="13" class="lang-ativo" aria-hidden="true" />
        </button>
      </div>
    </Transition>
  </div>
</template>
