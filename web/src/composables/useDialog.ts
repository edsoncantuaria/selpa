import { nextTick, onMounted, onUnmounted, type Ref } from "vue";

const stack: symbol[] = [];
const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]):not([hidden]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Foco inicial, ciclo de Tab, Esc só no diálogo do topo e devolução do foco ao fechar. */
export function useDialog(panel: Ref<HTMLElement | null>, close: () => void): void {
  const self = Symbol("dialog");
  let previous: HTMLElement | null = null;

  function onKeydown(event: KeyboardEvent): void {
    if (stack[stack.length - 1] !== self || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab" || !panel.value) return;
    const items = [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const inside = panel.value.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || !inside)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first.focus(); }
  }

  onMounted(async () => {
    previous = document.activeElement as HTMLElement | null;
    stack.push(self);
    window.addEventListener("keydown", onKeydown);
    await nextTick();
    if (!panel.value) return;
    const field = panel.value.querySelector<HTMLElement>("input:not([hidden]), textarea");
    (field ?? panel.value.querySelector<HTMLElement>(FOCUSABLE))?.focus();
  });
  onUnmounted(() => {
    window.removeEventListener("keydown", onKeydown);
    stack.splice(stack.indexOf(self), 1);
    previous?.focus();
  });
}
