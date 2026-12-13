<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { api, type AuditRow, type McpKeyInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiModal from "./UiModal.vue";

interface CatalogTool { name: string; scope: string; description: string }
interface Catalog { tools: CatalogTool[]; resources: { uri: string; description: string }[]; prompts: { name: string; description: string }[] }

const props = defineProps<{ t: Messages; locale: Locale; notify: (msg: string) => void }>();
const keys = ref<McpKeyInfo[]>([]);
const audit = ref<AuditRow[]>([]);
const catalog = ref<Catalog | null>(null);
const error = ref("");
const showForm = ref(false);
const newToken = ref("");
const confirmRevoke = ref<McpKeyInfo | null>(null);
const showInfo = ref(false);
const form = reactive({ name: "", catalog: true, ordersRead: true, ordersWrite: false });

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
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function revoke(): Promise<void> {
  if (!confirmRevoke.value) return;
  await api(`/api/mcp-keys/${confirmRevoke.value.id}`, { method: "DELETE" });
  confirmRevoke.value = null;
  await load();
}
async function copyToken(): Promise<void> {
  await navigator.clipboard.writeText(newToken.value);
  props.notify(props.t.copied);
}
</script>

<template>
  <div>
    <div class="topo">
      <h1>{{ t.mcpTitle }}</h1>
      <button class="info-btn" :aria-expanded="showInfo" aria-label="MCP" @click="showInfo = !showInfo">i</button>
      <div class="spacer" />
      <button class="btn btn-acao" @click="showForm = true">{{ t.newKey }}</button>
    </div>
    <div v-if="showInfo" class="popover">{{ t.infoMcp }} {{ t.infoConfirm }}</div>
    <p class="sub">{{ t.mcpSub }}</p>
    <div v-if="error" class="erro-box" role="alert">{{ error }}</div>

    <div v-if="newToken" class="chave-nova">
      <p style="margin:0 0 8px; font-weight:600">{{ t.keyOnce }}</p>
      <code>{{ newToken }}</code>
      <div style="margin-top:12px"><button class="btn btn-claro btn-pequeno" @click="copyToken">{{ t.copy }}</button></div>
    </div>

    <section class="secao">
      <h2>{{ t.keysTitle }}</h2>
      <div v-if="!keys.length" class="vazio">{{ t.auditEmpty }}</div>
      <div v-for="key in keys" :key="key.id" class="ferramenta-linha">
        <strong>{{ key.name }}</strong>
        <span class="desc">{{ key.scopes.split(",").join(" · ") }} —
          {{ key.revokedAt ? t.revoked : key.lastUsedAt ? `${t.lastUsed} ${new Date(key.lastUsedAt).toLocaleString(localeTag[locale])}` : t.neverUsed }}</span>
        <span v-if="key.revokedAt" class="selo erro">{{ t.revoked }}</span>
        <button v-else class="btn btn-vazado btn-pequeno" @click="confirmRevoke = key">{{ t.revoke }}</button>
      </div>
    </section>

    <section v-if="catalog" class="secao">
      <h2>{{ t.toolsTitle }}</h2>
      <div v-for="tool in catalog.tools" :key="tool.name" class="ferramenta-linha">
        <code>{{ tool.name }}</code><span class="selo info">{{ tool.scope }}</span>
        <span class="desc">{{ tool.description }}</span>
      </div>
      <h3>{{ t.resources }}</h3>
      <div v-for="resource in catalog.resources" :key="resource.uri" class="ferramenta-linha">
        <code>{{ resource.uri }}</code><span class="desc">{{ resource.description }}</span>
      </div>
      <h3>{{ t.prompts }}</h3>
      <div v-for="prompt in catalog.prompts" :key="prompt.name" class="ferramenta-linha">
        <code>{{ prompt.name }}</code><span class="desc">{{ prompt.description }}</span>
      </div>
    </section>

    <section class="secao">
      <h2>{{ t.connectTitle }}</h2>
      <p class="sub" style="margin:0">{{ t.connectBody }}</p>
    </section>

    <section class="secao">
      <h2>{{ t.auditTitle }}</h2>
      <div v-if="!audit.length" class="vazio">{{ t.auditEmpty }}</div>
      <div v-else class="tabela-wrap">
        <table>
          <thead><tr><th>{{ t.toolsTitle }}</th><th>{{ t.keyName }}</th><th>{{ t.total }}</th><th>ms</th></tr></thead>
          <tbody>
            <tr v-for="row in audit" :key="row.id">
              <td>
                <code class="mono">{{ row.tool }}</code>
                <div class="itens-pedido">{{ row.detail }}</div>
              </td>
              <td>{{ row.keyName ?? "—" }}<div class="itens-pedido">{{ new Date(row.createdAt).toLocaleString(localeTag[locale]) }}</div></td>
              <td><span class="selo" :class="row.ok ? 'ok' : 'erro'">{{ row.ok ? t.callOk : t.callError }}</span></td>
              <td class="num">{{ row.durationMs }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <UiModal v-if="showForm" :title="t.newKey" @close="showForm = false">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <label class="campo"><span>{{ t.keyName }}</span><input v-model="form.name" type="text" /></label>
      <p style="font-weight:600">{{ t.scopes }}</p>
      <label class="check"><input v-model="form.catalog" type="checkbox" /> {{ t.scopeCatalog }}</label>
      <label class="check"><input v-model="form.ordersRead" type="checkbox" /> {{ t.scopeOrdersRead }}</label>
      <label class="check"><input v-model="form.ordersWrite" type="checkbox" /> {{ t.scopeOrdersWrite }}</label>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button class="btn btn-acao" @click="createKey">{{ t.newKey }}</button>
      </div>
    </UiModal>

    <UiModal v-if="confirmRevoke" :title="t.revoke" @close="confirmRevoke = null">
      <p>{{ t.confirmRevoke }}</p>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="confirmRevoke = null">{{ t.cancel }}</button>
        <button class="btn btn-perigo" @click="revoke">{{ t.yes }}</button>
      </div>
    </UiModal>
  </div>
</template>
