<script lang="ts">
export type StoreSub = "profile" | "integrations";
</script>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Download } from "lucide-vue-next";
import { api, type NotifyFn, type StoreInfo } from "../api";
import type { Messages } from "../i18n";
import UiSelect from "./UiSelect.vue";
import PhotoField from "./PhotoField.vue";

type IntegrationId = "smtp" | "pix" | "stripe" | "mercadoPago" | "mcp";

const props = defineProps<{ t: Messages; store: StoreInfo; notify: NotifyFn; sub: StoreSub }>();
const emit = defineEmits<{ saved: [store: StoreInfo] }>();
const form = reactive({
  name: props.store.name, description: props.store.description,
  logo: props.store.logo, photo: props.store.photo, currency: props.store.currency,
});
const error = ref("");
const status = ref<Record<IntegrationId, boolean> | null>(null);
const currencyOptions = [
  { value: "BRL", label: "BRL (R$)" },
  { value: "USD", label: "USD (US$)" },
  { value: "EUR", label: "EUR (€)" },
];

const integrations = computed<{ id: IntegrationId; name: string; vars: string; desc: string }[]>(() => [
  { id: "smtp", name: props.t.intSmtp, vars: props.t.intSmtpVar, desc: props.t.intSmtpDesc },
  { id: "pix", name: props.t.intPix, vars: props.t.intPixVar, desc: props.t.intPixDesc },
  { id: "stripe", name: props.t.intStripe, vars: props.t.intStripeVar, desc: props.t.intStripeDesc },
  { id: "mercadoPago", name: props.t.intMercadoPago, vars: props.t.intMercadoPagoVar, desc: props.t.intMercadoPagoDesc },
  { id: "mcp", name: props.t.intMcp, vars: props.t.intMcpVar, desc: props.t.intMcpDesc },
]);

onMounted(async () => {
  try {
    status.value = (await api<{ integrations: Record<IntegrationId, boolean> }>("/api/integrations")).integrations;
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
});

async function save(): Promise<void> {
  error.value = "";
  try {
    const data = await api<{ store: StoreInfo }>("/api/store", { method: "PUT", body: JSON.stringify(form) });
    emit("saved", data.store);
    props.notify(props.t.storeSaved);
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}

defineExpose({ save });
</script>

<template>
  <div class="painel-area">
    <div v-if="error" class="erro-box" role="alert">{{ error }}</div>

    <section v-if="sub === 'profile'" class="secao">
      <div class="grade-campos">
        <div class="campo">
          <span class="campo-rotulo">{{ t.storePhoto }}</span>
          <PhotoField v-model="form.photo" :label="t.storePhoto" :choose-label="t.photoChoose" :change-label="t.photoChange" :remove-label="t.photoRemove" />
        </div>
        <div class="campo">
          <span class="campo-rotulo">{{ t.storeLogo }}</span>
          <PhotoField v-model="form.logo" :label="t.storeLogo" :choose-label="t.photoChoose" :change-label="t.photoChange" :remove-label="t.photoRemove" />
        </div>
        <label class="campo"><span>{{ t.storeName }}</span><input v-model="form.name" type="text" /></label>
        <div class="campo">
          <span class="campo-rotulo">{{ t.currency }}</span>
          <UiSelect v-model="form.currency" :options="currencyOptions" :label="t.currency" />
        </div>
      </div>
      <label class="campo"><span>{{ t.storeDesc }}</span><textarea v-model="form.description" /></label>
      <a class="btn btn-vazado" href="/api/export" download><Download :size="14" aria-hidden="true" /> {{ t.exportData }}</a>
    </section>

    <section v-else class="secao">
      <h2>{{ t.integrationTitle }}</h2>
      <p class="sub">{{ t.integrationSub }}</p>
      <div v-for="item in integrations" :key="item.id" class="integracao">
        <div>
          <h3>{{ item.name }}</h3>
          <p>{{ item.desc }}</p>
        </div>
        <span v-if="status" class="selo" :class="status[item.id] ? 'ok' : 'aviso'">
          {{ status[item.id] ? t.configured : t.notConfigured }}
        </span>
        <code>{{ item.vars }}</code>
      </div>
    </section>
  </div>
</template>
