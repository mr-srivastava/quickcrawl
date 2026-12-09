<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { crawlPage, PlaygroundRequestError } from './api';
  import { syncPlaygroundUrl } from './lib/browser';
  import { loadRecentUrls, rememberUrl } from './lib/history';
  import { LOADING_STAGES } from './lib/loading-stages';
  import PlaygroundCommandBar from './PlaygroundCommandBar.svelte';
  import PlaygroundOutputPanel from './PlaygroundOutputPanel.svelte';
  import type PlaygroundResults from './PlaygroundResults.svelte';
  import type { PlaygroundInit, PlaygroundState } from './types';

  let {
    init,
    baseUrl = '',
    initialUrl = '',
  }: {
    init: PlaygroundInit;
    baseUrl?: string;
    initialUrl?: string;
  } = $props();

  let state = $state<PlaygroundState>({ type: 'idle' });
  let ResultsComponent = $state<typeof PlaygroundResults>();
  let sanitizedPreviewHtml = $state('');
  let recentUrls = $state<string[]>(loadRecentUrls());
  let activeController: AbortController | undefined;
  let autoStarted = false;
  let loadingStageIndex = $state(0);
  let stageTimer: number | undefined;
  let lastSubmittedUrl = $state('');

  const loadingStage = $derived(LOADING_STAGES[loadingStageIndex]);

  $effect(() => {
    if (state.type !== 'loading') {
      if (stageTimer !== undefined) {
        window.clearInterval(stageTimer);
        stageTimer = undefined;
      }
      loadingStageIndex = 0;
      return;
    }

    loadingStageIndex = 0;
    stageTimer = window.setInterval(() => {
      loadingStageIndex = Math.min(
        loadingStageIndex + 1,
        LOADING_STAGES.length - 1,
      );
    }, 900);
  });

  function cancel() {
    activeController?.abort();
    activeController = undefined;
    if (state.type === 'loading') {
      state = { type: 'cancelled', url: state.url };
    }
  }

  /** Loads the lazy result view; failures are display errors, not network errors. */
  async function loadResultView(markdown: string) {
    try {
      const [{ default: component }, { renderMarkdown }] = await Promise.all([
        import('./PlaygroundResults.svelte'),
        import('./markdown'),
      ]);
      return { component, html: renderMarkdown(markdown) };
    } catch {
      throw new PlaygroundRequestError({
        kind: 'render',
        message: 'The result could not be displayed. Try again.',
      });
    }
  }

  async function submit(url: string) {
    if (state.type === 'loading') return;

    const trimmed = url.trim();
    if (trimmed === '') return;

    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    lastSubmittedUrl = trimmed;
    state = { type: 'loading', url: trimmed };
    syncPlaygroundUrl(trimmed);

    try {
      const response = await crawlPage(init.endpoint, trimmed, controller.signal);
      const view = await loadResultView(response.data.markdown);
      if (controller.signal.aborted) return;

      ResultsComponent = view.component;
      sanitizedPreviewHtml = view.html;
      recentUrls = rememberUrl(trimmed);
      state = { type: 'success', url: trimmed, response };
    } catch (error) {
      if (controller.signal.aborted) return;
      const playgroundError =
        error instanceof PlaygroundRequestError
          ? error.playgroundError
          : {
              kind: 'network' as const,
              message:
                error instanceof Error ? error.message : String(error),
            };
      state = { type: 'error', url: trimmed, error: playgroundError };
    } finally {
      if (activeController === controller) activeController = undefined;
    }
  }

  function retryLast() {
    if (lastSubmittedUrl.trim() === '') return;
    void submit(lastSubmittedUrl);
  }

  // Auto-start once when arriving from home with ?url=…
  $effect(() => {
    const url = initialUrl.trim();
    if (autoStarted || url === '') return;
    autoStarted = true;
    untrack(() => void submit(url));
  });

  onDestroy(() => {
    if (stageTimer !== undefined) window.clearInterval(stageTimer);
    activeController?.abort();
  });
</script>

<div class="flex min-h-0 flex-1 flex-col gap-5">
  <PlaygroundCommandBar
    exampleUrls={init.exampleUrls}
    {recentUrls}
    isLoading={state.type === 'loading'}
    {loadingStage}
    baseUrl={baseUrl || (typeof window !== 'undefined' ? window.location.origin : '')}
    endpoint={init.endpoint}
    {initialUrl}
    error={state.type === 'error' ? state.error : undefined}
    onSubmit={submit}
    onCancel={cancel}
  />
  <PlaygroundOutputPanel
    {state}
    {loadingStage}
    loadingStageIndex={loadingStageIndex}
    {sanitizedPreviewHtml}
    {ResultsComponent}
    onRetry={retryLast}
  />
</div>
