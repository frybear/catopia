<script lang="ts">
  import { decodeExport, encodeExport, type SaveData } from './save';

  let { save, onImport, onClose }: { save: SaveData; onImport: (data: SaveData) => void; onClose: () => void } =
    $props();

  let dialog = $state<HTMLDialogElement>();
  const code = $derived(encodeExport(save));
  let importText = $state('');
  let message = $state('');
  let error = $state('');

  $effect(() => {
    dialog?.showModal();
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      message = 'Copied!';
    } catch {
      message = 'Select the code and copy it by hand.';
    }
  }

  function doImport() {
    error = '';
    try {
      const data = decodeExport(importText);
      if (!confirm(`Replace this device's progress with the imported save (${data.cats.length} cats)?`)) return;
      onImport(data);
      onClose();
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
  }
</script>

<dialog bind:this={dialog} onclose={onClose}>
  <h2>Save &amp; sync</h2>

  <section>
    <h3>Export</h3>
    <p>Copy this code and import it on another device to bring your cats along.</p>
    <textarea readonly rows="4" value={code} onfocus={(e) => e.currentTarget.select()}></textarea>
    <button onclick={copy}>Copy code</button>
    <span class="note">{message}</span>
  </section>

  <section>
    <h3>Import</h3>
    <p>Paste a code from another device. This replaces the progress on this one.</p>
    <textarea rows="4" bind:value={importText} placeholder="CATOPIA1:…"></textarea>
    <button onclick={doImport} disabled={!importText.trim()}>Import</button>
    {#if error}<p class="error">{error}</p>{/if}
  </section>

  <form method="dialog"><button>Close</button></form>
</dialog>

<style>
  dialog {
    width: min(32rem, calc(100vw - 2rem));
    border: 3px solid var(--ink);
    border-radius: 16px;
    background: var(--paper);
    color: var(--ink);
    padding: 1rem 1.25rem;
  }
  dialog::backdrop {
    background: rgb(43 43 43 / 0.35);
  }
  h2 {
    margin: 0 0 0.5rem;
  }
  h3 {
    margin: 1rem 0 0.25rem;
    font-size: 1rem;
  }
  p {
    margin: 0 0 0.5rem;
    font-size: 0.9rem;
  }
  textarea {
    display: block;
    width: 100%;
    box-sizing: border-box;
    font-family: ui-monospace, monospace;
    font-size: 0.75rem;
    margin-bottom: 0.5rem;
    word-break: break-all;
  }
  .note {
    margin-left: 0.5rem;
    font-size: 0.85rem;
  }
  .error {
    color: #c0392b;
  }
  form {
    margin-top: 1rem;
    text-align: right;
  }
</style>
