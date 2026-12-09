<script setup lang="ts">
// The app's plain buttons. `primary` is a dialog's main action, `outline` the one beside it (Cancel),
// `icon` a small bordered square holding one icon, as in a list's header. Native attributes and listeners pass through.
withDefaults(defineProps<{ variant?: 'primary' | 'outline' | 'icon'; type?: 'button' | 'submit' }>(), { variant: 'outline', type: 'button' })

const VARIANTS = {
  primary: 'h-7 rounded-md bg-primary px-3 font-medium text-primary-foreground disabled:opacity-50',
  outline: 'h-7 rounded-md border px-3 font-medium hover:bg-accent',
  icon: 'flex size-7 shrink-0 items-center justify-center rounded-md border hover:bg-accent hover:text-accent-foreground',
}
</script>

<template>
  <button :type="type" :class="VARIANTS[variant]"><slot /></button>
</template>
