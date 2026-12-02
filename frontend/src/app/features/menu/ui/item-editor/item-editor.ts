import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MenuApi } from '@features/menu/data-access/menu.api';
import { errorMessage } from '@core/http/api-error';
import { Category, DIETARY_TAGS, DietaryTag, MenuItem, ModifierGroup, SaveMenuItem } from '@shared/models';
import { Toasts } from '@core/ui/toasts';
import { Icon } from '@shared/ui/icon/icon';

/** Create or edit a menu item, including option groups such as "Size" or "Extras". */
@Component({
  selector: 'app-item-editor',
  imports: [ReactiveFormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-editor.html',
  styleUrl: './item-editor.scss',
})
export class ItemEditor implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly menuApi = inject(MenuApi);
  private readonly toasts = inject(Toasts);
  private readonly fb = inject(FormBuilder);

  readonly item = input<MenuItem | null>(null);
  readonly categories = input.required<Category[]>();
  readonly defaultCategoryId = input('');
  readonly currency = input('INR');
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly allTags = DIETARY_TAGS;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmDelete = signal(false);
  protected readonly tags = signal<DietaryTag[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    description: [''],
    categoryId: ['', Validators.required],
    price: [0, [Validators.required, Validators.min(0)]],
    prepMinutes: [10, [Validators.required, Validators.min(0), Validators.max(240)]],
    calories: [null as number | null],
    imageUrl: [''],
    isActive: [true],
    modifierGroups: this.fb.array<FormGroup>([]),
  });

  protected get groups() {
    return this.form.controls.modifierGroups;
  }

  ngOnInit() {
    const i = this.item();
    this.form.patchValue({
      name: i?.name ?? '',
      description: i?.description ?? '',
      categoryId: i?.categoryId ?? this.defaultCategoryId(),
      price: i?.price ?? 0,
      prepMinutes: i?.prepMinutes ?? 10,
      calories: i?.calories ?? null,
      imageUrl: i?.imageUrl ?? '',
      isActive: i?.isActive ?? true,
    });
    this.tags.set([...(i?.tags ?? [])]);
    for (const g of i?.modifierGroups ?? []) this.groups.push(this.groupForm(g));
  }

  protected invalid(name: 'name' | 'price') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected groupForms() {
    return this.groups.controls;
  }

  protected optionForms(gi: number) {
    return (this.groups.at(gi).get('options') as FormArray).controls;
  }

  private groupForm(g?: ModifierGroup) {
    return this.fb.nonNullable.group({
      id: [g?.id ?? ''],
      name: [g?.name ?? '', Validators.required],
      minSelect: [g?.minSelect ?? 0],
      maxSelect: [g?.maxSelect ?? 1],
      options: this.fb.array((g?.options ?? [{ id: '', name: '', priceDelta: 0 }]).map((o) =>
        this.fb.nonNullable.group({ id: [o.id], name: [o.name, Validators.required], priceDelta: [o.priceDelta] }))),
    });
  }

  protected addGroup() {
    this.groups.push(this.groupForm());
  }

  protected removeGroup(i: number) {
    this.groups.removeAt(i);
  }

  protected addOption(gi: number) {
    (this.groups.at(gi).get('options') as FormArray).push(this.fb.nonNullable.group({ id: [''], name: ['', Validators.required], priceDelta: [0] }));
  }

  protected removeOption(gi: number, oi: number) {
    (this.groups.at(gi).get('options') as FormArray).removeAt(oi);
  }

  protected hasTag(t: DietaryTag) {
    return this.tags().includes(t);
  }

  protected toggleTag(t: DietaryTag) {
    this.tags.update((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]));
  }

  protected async save() {
    this.form.markAllAsTouched();
    if (this.form.controls.name.invalid || this.form.controls.price.invalid) return;
    const v = this.form.getRawValue();
    const body: SaveMenuItem = {
      categoryId: v.categoryId,
      name: v.name,
      description: v.description || null,
      price: Number(v.price),
      prepMinutes: Number(v.prepMinutes),
      calories: v.calories === null || (v.calories as unknown) === '' ? null : Number(v.calories),
      imageUrl: v.imageUrl || null,
      isActive: v.isActive,
      tags: this.tags(),
      modifierGroups: (v.modifierGroups as unknown as ModifierGroup[]).map((g) => ({
        id: g.id || '00000000-0000-0000-0000-000000000000',
        name: g.name,
        minSelect: Number(g.minSelect),
        maxSelect: Number(g.maxSelect),
        options: g.options.map((o) => ({ id: o.id || '00000000-0000-0000-0000-000000000000', name: o.name, priceDelta: Number(o.priceDelta) || 0 })),
      })),
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      const i = this.item();
      if (i) await this.menuApi.updateItem(i.id, body);
      else await this.menuApi.createItem(body);
      this.toasts.show(i ? `${body.name} saved` : `${body.name} added to the menu`);
      if (!this.destroyRef.destroyed) this.saved.emit(); // the editor may have been closed meanwhile
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove() {
    const i = this.item();
    if (!i) return;
    try {
      await this.menuApi.deleteItem(i.id);
      this.toasts.show(`${i.name} deleted`);
      if (!this.destroyRef.destroyed) this.saved.emit(); // the editor may have been closed meanwhile
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
