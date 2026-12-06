<script lang="ts">
  /**
   * Pill toggle for choosing one of 2–4 views of the same list (styled in
   * app.css as the radio-group). Use chips instead when there are more
   * options or their number depends on the data.
   */
  let {
    name,
    label,
    options,
    value,
    disabled = false,
    onchange
  }: {
    name: string;
    label: string;
    options: { value: string; label: string; count?: number }[];
    /** A value outside `options` leaves every pill unselected */
    value: string;
    disabled?: boolean;
    onchange: (value: string) => void;
  } = $props();
</script>

<div role="radiogroup" aria-label={label} data-scope="radio-group" data-part="root">
  {#each options as o (o.value)}
    {@const checked = value === o.value}
    <label
      data-scope="radio-group"
      data-part="item"
      data-state={checked ? 'checked' : 'unchecked'}
      data-disabled={disabled ? '' : undefined}
    >
      <input
        type="radio"
        data-scope="radio-group"
        data-part="item-hidden-input"
        {name}
        value={o.value}
        {checked}
        {disabled}
        onchange={() => onchange(o.value)}
      />
      <span data-scope="radio-group" data-part="item-text">
        {o.label}
        {#if o.count !== undefined}
          <span class="tabular-nums opacity-70 ml-1">{o.count}</span>
        {/if}
      </span>
    </label>
  {/each}
</div>
