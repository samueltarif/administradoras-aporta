<script setup lang="ts">
// Logotipo oficial (public/logo.png). `inverted` = sobre fundo escuro (menu lateral e tela de login).
withDefaults(defineProps<{ inverted?: boolean }>(), { inverted: false })
</script>

<template>
  <div class="flex items-center gap-3 select-none">
    <img src="/logo.png" alt="APORTASEG" width="512" height="512" class="size-11 shrink-0 object-contain drop-shadow-sm">
    <span class="leading-tight">
      <span class="block text-base font-extrabold tracking-tight" :class="inverted ? 'text-white' : 'text-brand-navy'">APORTASEG</span>
      <span class="block text-[10px] font-semibold tracking-wide uppercase" :class="inverted ? 'text-brand-yellow' : 'text-brand-green'">Portal de Gestão</span>
    </span>
  </div>
</template>
