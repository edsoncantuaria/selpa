<script setup lang="ts">
import { ref } from "vue";
import { ImagePlus } from "lucide-vue-next";

defineProps<{ modelValue: string; label: string; chooseLabel?: string; changeLabel?: string; removeLabel?: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const input = ref<HTMLInputElement | null>(null);

function onFile(event: Event): void {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    emit("update:modelValue", canvas.toDataURL("image/jpeg", 0.85));
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
</script>

<template>
  <div class="foto-campo">
    <div class="foto-previa">
      <img v-if="modelValue" :src="modelValue" :alt="label" />
      <ImagePlus v-else :size="20" aria-hidden="true" />
    </div>
    <div class="foto-acoes">
      <button type="button" class="btn btn-vazado btn-pequeno" @click="input?.click()">
        {{ modelValue ? (changeLabel ?? "Change photo") : (chooseLabel ?? "Choose photo") }}
      </button>
      <button v-if="modelValue" type="button" class="btn btn-vazado btn-pequeno" @click="emit('update:modelValue', '')">
        {{ removeLabel ?? "Remove" }}
      </button>
    </div>
    <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onFile" />
  </div>
</template>
