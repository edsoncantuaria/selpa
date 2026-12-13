<script setup lang="ts">
import { reactive, ref } from "vue";
import { api, type NotifyFn, type StoreInfo } from "../api";
import type { Messages } from "../i18n";
import UiSelect from "./UiSelect.vue";
import PhotoField from "./PhotoField.vue";

const props = defineProps<{ t: Messages; store: StoreInfo; notify: NotifyFn }>();
const emit = defineEmits<{ saved: [store: StoreInfo] }>();
const form = reactive({
  name: props.store.name, description: props.store.description,
  logo: props.store.logo, photo: props.store.photo, currency: props.store.currency,
});
const error = ref("");
const currencyOptions = [
  { value: "BRL", label: "BRL — real" },
  { value: "USD", label: "USD — dollar" },
  { value: "EUR", label: "EUR — euro" },
];

async function save(): Promise<void> {
  error.value = "";
  try {
    const data = await api<{ store: StoreInfo }>("/api/store", { method: "PUT", body: JSON.stringify(form) });
    emit("saved", data.store);
    props.notify(props.t.save);
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
</script>

<template>
  <div>
    <div class="topo"><h1>{{ t.storeTitle }}</h1></div>
    <p class="sub">{{ t.storeSub }}</p>
    <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
    <section class="secao">
      <div class="grade-campos">
        <label class="campo"><span>{{ t.storePhoto }}</span><PhotoField v-model="form.photo" :label="t.storePhoto" :choose-label="t.photoChoose" :change-label="t.photoChange" :remove-label="t.photoRemove" /></label>
        <label class="campo"><span>{{ t.storeLogo }}</span><PhotoField v-model="form.logo" :label="t.storeLogo" :choose-label="t.photoChoose" :change-label="t.photoChange" :remove-label="t.photoRemove" /></label>
        <label class="campo"><span>{{ t.storeName }}</span><input v-model="form.name" type="text" /></label>
        <label class="campo"><span>{{ t.currency }}</span>
          <UiSelect v-model="form.currency" :options="currencyOptions" :label="t.currency" /></label>
      </div>
      <label class="campo"><span>{{ t.storeDesc }}</span><textarea v-model="form.description" /></label>
      <button class="btn btn-acao" @click="save">{{ t.saveStore }}</button>
    </section>
  </div>
</template>
