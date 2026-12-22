<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ChevronDown, ChevronRight, Info } from "lucide-vue-next";
import { api, type AuditRow, type McpKeyInfo, type NotifyFn } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiModal from "./UiModal.vue";
import UiCheck from "./UiCheck.vue";

export type McpSub = "keys" | "catalog" | "audit";

interface CatalogTool { name: string; scope: string; description: string }
interface Catalog { tools: CatalogTool[]; resources: { uri: string; description: string }[]; prompts: { name: string; description: string }[] }
interface AccordionEntry { code: string; scope?: string; description: string }
interface AccordionGroup { id: string; title: string; entries: AccordionEntry[] }

const props = defineProps<{ t: Messages; locale: Locale; notify: NotifyFn; sub: McpSub }>();
const emit = defineEmits<{ changed: [] }>();
const keys = ref<McpKeyInfo[]>([]);
const audit = ref<AuditRow[]>([]);
const catalog = ref<Catalog | null>(null);
const error = ref("");
const showForm = ref(false);
const newToken = ref("");
const confirmRevoke = ref<McpKeyInfo | null>(null);
const showInfo = ref(false);
const openGroups = reactive<Record<string, boolean>>({});
const form = reactive({ name: "", catalog: true, ordersRead: true, ordersWrite: false });

const catalogGroups = computed<AccordionGroup[]>(() => {
  if (!catalog.value) return [];
  const catalogTools = catalog.value.tools
    .filter((tool) => tool.scope.startsWith("catalog:"))
    .map((tool) => ({ code: tool.name, scope: tool.scope, description: tool.description }));
  const orderTools = catalog.value.tools
    .filter((tool) => !tool.scope.startsWith("catalog:"))
    .map((tool) => ({ code: tool.name, scope: tool.scope, description: tool.description }));
  return [
    { id: "catalog", title: props.t.mcpGroupCatalog, entries: catalogTools },
    { id: "orders", title: props.t.mcpGroupOrders, entries: orderTools },
    {
      id: "resources",
      title: props.t.mcpGroupResources,
      entries: catalog.value.resources.map((r) => ({ code: r.uri, description: r.description })),
    },
    {
      id: "prompts",
      title: props.t.mcpGroupPrompts,
      entries: catalog.value.prompts.map((p) => ({ code: p.name, description: p.description })),
    },
  ].filter((g) => g.entries.length > 0);
});

function toggleGroup(id: string): void {
  openGroups[id] = !openGroups[id];
}
function openForm(): void {
  error.value = "";
  Object.assign(form, { name: "", catalog: true, ordersRead: true, ordersWrite: false });
  showForm.value = true;
}

async function load(): Promise<void> {
  try {
    const [k, a, c] = await Promise.all([
      api<{ keys: McpKeyInfo[] }>("/api/mcp-keys"),
      api<{ audit: AuditRow[] }>("/api/mcp-audit"),
      api<Catalog>("/api/mcp-catalog"),
    ]);
    keys.value = k.keys; audit.value = a.audit; catalog.value = c;
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
onMounted(load);

async function createKey(): Promise<void> {
  error.value = "";
  const scopes = [
    ...(form.catalog ? ["catalog:read"] : []),
    ...(form.ordersRead ? ["orders:read"] : []),
    ...(form.ordersWrite ? ["orders:write"] : []),
  ];
  try {
    const data = await api<{ token: string }>("/api/mcp-keys", {
      method: "POST", body: JSON.stringify({ name: form.name, scopes }),
    });
    newToken.value = data.token;
    showForm.value = false;
    await load();
    emit("changed");
    props.notify(props.t.keyCreated, { label: props.t.copy, onClick: () => void copyToken() });
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function revoke(): Promise<void> {
  if (!confirmRevoke.value) return;
  error.value = "";
  try {
    await api(`/api/mcp-keys/${confirmRevoke.value.id}`, { method: "DELETE" });
    confirmRevoke.value = null;
    props.notify(props.t.keyRevoked);
    await load();
    emit("changed");
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function copyToken(): Promise<void> {
  if (!newToken.value) return;
  try {
    await navigator.clipboard.writeText(newToken.value);
  } catch {
    return; // sem acesso à área de transferência, a caixa fica para copiar manualmente
  }
  newToken.value = "";
  props.notify(props.t.copied);
}

defineExpose({ openForm });
</script>

<template>
  <div class="painel-area">
    <div v-if="error && !showForm" class="erro-box" role="alert">{{ error }}</div>

    <div class="explicacao-linha">
      <button
        type="button"
        class="info-btn"
        :aria-expanded="showInfo"
        :aria-label="t.aboutMcp"
        @click="showInfo = !showInfo"
      >
        <Info :size="15" aria-hidden="true" />
      </button>
      <span class="sub" style="margin:0">{{ t.aboutMcp }}</span>
    </div>
    <div v-if="showInfo" class="popover">{{ t.infoMcp }} {{ t.infoConfirm }}</div>

    <div v-if="newToken" class="chave-nova">
      <p style="margin:0 0 8px; font-weight:600">{{ t.keyOnce }}</p>
      <code>{{ newToken }}</code>
      <div style="margin-top:12px">
        <button type="button" class="btn btn-claro btn-pequeno" @click="copyToken">{{ t.copy }}</button>
      </div>
    </div>

    <section v-if="sub === 'keys'" class="secao">
      <h2>{{ t.keysTitle }}</h2>
      <div v-if="!keys.length" class="vazio">
        <p>{{ t.emptyKeys }}</p>
        <button type="button" class="btn btn-vazado" @click="openForm">{{ t.newKey }}</button>
      </div>
      <div v-for="key in keys" :key="key.id" class="ferramenta-linha">
        <strong>{{ key.name }}</strong>
        <span class="desc">{{ key.scopes.split(",").join(" · ") }} —
          {{ key.revokedAt ? t.revoked : key.lastUsedAt ? `${t.lastUsed} ${new Date(key.lastUsedAt).toLocaleString(localeTag[locale])}` : t.neverUsed }}</span>
        <span v-if="key.revokedAt" class="selo erro">{{ t.revoked }}</span>
        <button v-else type="button" class="btn btn-vazado btn-pequeno" @click="confirmRevoke = key">{{ t.revoke }}</button>
      </div>
    </section>

    <section v-else-if="sub === 'catalog'" class="secao">
      <h2>{{ t.toolsTitle }}</h2>
      <p class="sub">{{ t.mcpCatalogHint }}</p>
      <div v-if="catalog" class="acordeao">
        <div v-for="group in catalogGroups" :key="group.id" class="acordeao-grupo">
          <button
            type="button"
            class="acordeao-topo"
            :aria-expanded="Boolean(openGroups[group.id])"
            @click="toggleGroup(group.id)"
          >
            <span class="acordeao-titulo">{{ group.title }}</span>
            <span class="acordeao-seta" aria-hidden="true">
              <ChevronDown v-if="openGroups[group.id]" :size="15" />
              <ChevronRight v-else :size="15" />
            </span>
          </button>
          <div v-if="openGroups[group.id]" class="acordeao-corpo">
            <div v-for="entry in group.entries" :key="entry.code" class="ferramenta-linha">
              <code>{{ entry.code }}</code>
              <span v-if="entry.scope" class="selo info">{{ entry.scope }}</span>
              <span class="desc">{{ t.mcpDesc[entry.code] ?? entry.description }}</span>
            </div>
          </div>
        </div>
        <div class="acordeao-grupo">
          <button
            type="button"
            class="acordeao-topo"
            :aria-expanded="Boolean(openGroups.connect)"
            @click="toggleGroup('connect')"
          >
            <span class="acordeao-titulo">{{ t.connectTitle }}</span>
            <span class="acordeao-seta" aria-hidden="true">
              <ChevronDown v-if="openGroups.connect" :size="15" />
              <ChevronRight v-else :size="15" />
            </span>
          </button>
          <div v-if="openGroups.connect" class="acordeao-corpo">
            <p class="sub" style="margin:8px 0">{{ t.connectBody }}</p>
          </div>
        </div>
      </div>
    </section>

    <section v-else class="secao">
      <h2>{{ t.auditTitle }}</h2>
      <div v-if="!audit.length" class="vazio">{{ t.auditEmpty }}</div>
      <div v-else class="tabela-wrap">
        <table class="tabela">
          <thead>
            <tr>
              <th>{{ t.auditTool }}</th>
              <th>{{ t.auditKey }}</th>
              <th>{{ t.auditResult }}</th>
              <th>{{ t.auditWhen }}</th>
              <th class="num">{{ t.auditDuration }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in audit" :key="row.id">
              <td>
                <code class="mono">{{ row.tool }}</code>
                <div class="itens-pedido">{{ row.detail }}</div>
              </td>
              <td :data-label="t.auditKey">{{ row.keyName ?? "—" }}</td>
              <td :data-label="t.auditResult"><span class="selo" :class="row.ok ? 'ok' : 'erro'">{{ row.ok ? t.callOk : t.callError }}</span></td>
              <td :data-label="t.auditWhen">{{ new Date(row.createdAt).toLocaleString(localeTag[locale]) }}</td>
              <td class="num" :data-label="t.auditDuration">{{ row.durationMs }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <UiModal v-if="showForm" :title="t.newKey" :close-label="t.close" @close="showForm = false">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <label class="campo"><span>{{ t.keyName }}</span><input v-model="form.name" type="text" /></label>
      <p style="font-weight:600">{{ t.scopes }}</p>
      <div>
        <UiCheck v-model="form.catalog" :label="t.scopeCatalog">{{ t.scopeCatalog }}</UiCheck>
        <UiCheck v-model="form.ordersRead" :label="t.scopeOrdersRead">{{ t.scopeOrdersRead }}</UiCheck>
        <UiCheck v-model="form.ordersWrite" :label="t.scopeOrdersWrite">{{ t.scopeOrdersWrite }}</UiCheck>
      </div>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button type="button" class="btn btn-acao" @click="createKey">{{ t.newKey }}</button>
      </div>
    </UiModal>

    <UiModal v-if="confirmRevoke" :title="t.revoke" :close-label="t.close" @close="confirmRevoke = null">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <p>{{ t.confirmRevoke }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="confirmRevoke = null">{{ t.cancel }}</button>
        <button type="button" class="btn btn-perigo" @click="revoke">{{ t.revoke }}</button>
      </div>
    </UiModal>
  </div>
</template>
