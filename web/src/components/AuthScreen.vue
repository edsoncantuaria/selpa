<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { api, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import LangSwitch from "./LangSwitch.vue";
import SelpaIcon from "./SelpaIcon.vue";

export type AuthView = "login" | "register" | "forgot" | "reset";

const props = defineProps<{ view: AuthView; t: Messages; locale: Locale; resetToken: string }>();
const emit = defineEmits<{
  open: [view: AuthView];
  back: [];
  setLocale: [locale: Locale];
  entered: [data: { owner: { name: string }; store: StoreInfo }];
  resetDone: [];
}>();
const auth = reactive({ name: "", email: "", password: "", storeName: "" });
const error = ref("");
const notice = ref("");

const copy = computed(() => ({
  login: { title: props.t.login, sub: props.t.authLoginSub, submit: props.t.login },
  register: { title: props.t.register, sub: props.t.authRegisterSub, submit: props.t.register },
  forgot: { title: props.t.forgot, sub: props.t.authForgotSub, submit: props.t.forgotSend },
  reset: { title: props.t.resetTitle, sub: props.t.authResetSub, submit: props.t.resetSave },
})[props.view]);

watch(() => props.view, () => { error.value = ""; notice.value = ""; });

function open(view: AuthView): void {
  emit("open", view);
}
const post = <T>(path: string, body: unknown): Promise<T> => api<T>(path, { method: "POST", body: JSON.stringify(body) });

async function submit(): Promise<void> {
  error.value = ""; notice.value = "";
  try {
    if (props.view === "forgot") {
      notice.value = (await post<{ message: string }>("/api/auth/forgot", { email: auth.email })).message;
    } else if (props.view === "reset") {
      await post("/api/auth/reset", { token: props.resetToken, password: auth.password });
      emit("resetDone");
    } else {
      emit("entered", await post(props.view === "register" ? "/api/auth/register" : "/api/auth/login", auth));
    }
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
</script>

<template>
  <div class="auth">
    <div class="auth-topo">
      <button type="button" class="marca-propria" @click="emit('back')">
        <SelpaIcon :size="28" />
        <span class="marca-texto"><strong>Selpa</strong></span>
      </button>
      <div class="spacer" />
      <LangSwitch :locale="locale" @change="emit('setLocale', $event)" />
    </div>
    <div class="auth-caixa">
      <div class="auth-marca"><SelpaIcon :size="26" /> Selpa</div>
      <h1>{{ copy.title }}</h1>
      <p class="auth-sub">{{ copy.sub }}</p>
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <div v-if="notice" class="ok-box" role="status">{{ notice }}</div>
      <form novalidate @submit.prevent="submit">
        <label v-if="view === 'register'" class="campo"><span>{{ t.name }}</span><input v-model="auth.name" type="text" autocomplete="name" /></label>
        <label v-if="view === 'register'" class="campo"><span>{{ t.storeName }}</span><input v-model="auth.storeName" type="text" /></label>
        <label v-if="view !== 'reset'" class="campo"><span>{{ t.email }}</span><input v-model="auth.email" type="email" autocomplete="email" /></label>
        <label v-if="view !== 'forgot'" class="campo"><span>{{ view === 'reset' ? t.newPassword : t.password }}</span>
          <input v-model="auth.password" type="password" :autocomplete="view === 'login' ? 'current-password' : 'new-password'" /></label>
        <button class="btn btn-acao" style="width:100%" type="submit">{{ copy.submit }}</button>
      </form>
      <div class="auth-links">
        <button v-if="view === 'login'" type="button" class="btn btn-vazado btn-pequeno" @click="open('register')">{{ t.register }}</button>
        <button v-if="view === 'login'" type="button" class="btn btn-vazado btn-pequeno" @click="open('forgot')">{{ t.forgot }}</button>
        <button v-if="view !== 'login'" type="button" class="btn btn-vazado btn-pequeno" @click="open('login')">{{ t.login }}</button>
        <button type="button" class="btn btn-texto btn-pequeno" @click="emit('back')">{{ t.back }}</button>
      </div>
    </div>
  </div>
</template>
