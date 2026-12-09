<script lang="ts">
  import { Braces, Copy, Terminal } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import { Button, buttonVariants } from '$playground/ui/button/index.js';
  import * as Collapsible from '$playground/ui/collapsible/index.js';
  import { Separator } from '$playground/ui/separator/index.js';
  import { CopyFeedback } from './lib/copy-feedback.svelte';

  let {
    baseUrl,
    endpoint,
    url,
  }: {
    baseUrl: string;
    endpoint: string;
    url: string;
  } = $props();

  const clipboard = new CopyFeedback();
  const targetUrl = $derived(url.trim() === '' ? 'https://example.com' : url.trim());
  const crawlUrl = $derived(`${baseUrl.replace(/\/$/, '')}${endpoint}`);

  const curlSnippet = $derived(
    `curl -X POST ${crawlUrl} \\\n` +
      `  -H 'Content-Type: application/json' \\\n` +
      `  -d '{"url":"${targetUrl}"}'`,
  );

  const fetchSnippet = $derived(
    `const response = await fetch('${crawlUrl}', {\n` +
      `  method: 'POST',\n` +
      `  headers: { 'Content-Type': 'application/json' },\n` +
      `  body: JSON.stringify({ url: '${targetUrl}' }),\n` +
      `});\n` +
      `const data = await response.json();`,
  );

  const snippets = $derived([
    { id: 'curl', icon: Terminal, code: curlSnippet },
    { id: 'fetch', icon: Braces, code: fetchSnippet },
  ]);

  let open = $state({ curl: true, fetch: true });

  onDestroy(() => clipboard.destroy());
</script>

<section class="px-5 py-4 sm:px-7" aria-label="API code snippets">
  <Separator class="mb-4" />
  <div class="grid gap-4 lg:grid-cols-2">
    {#each snippets as snippet (snippet.id)}
      <Collapsible.Root
        bind:open={open[snippet.id as keyof typeof open]}
        class="overflow-hidden rounded-lg border border-border"
      >
        <div class="flex items-center justify-between gap-3 px-3 py-2">
          <Collapsible.Trigger
            class={buttonVariants({
              variant: 'ghost',
              size: 'sm',
              class: 'font-mono text-xs text-muted-foreground',
            })}
          >
            <snippet.icon data-icon="inline-start" />
            {snippet.id}
          </Collapsible.Trigger>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-live="polite"
            onclick={(event) => {
              event.stopPropagation();
              clipboard.copy(snippet.id, snippet.code);
            }}
          >
            <Copy data-icon="inline-start" />
            {clipboard.copiedTarget === snippet.id ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <Collapsible.Content class="border-t border-border px-3 py-3">
          <pre class="code-block">{snippet.code}</pre>
        </Collapsible.Content>
      </Collapsible.Root>
    {/each}
  </div>
</section>
