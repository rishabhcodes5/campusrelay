import { useRef, useState } from 'react';
import { Check, ImagePlus, MapPin, Star, Upload, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { LoginView } from './LoginView';
import { ProductMedia } from './ProductMedia';
import { ToggleSwitch } from './ToggleSwitch';
import { CAMPUS_PICKUP_SPOTS, CATEGORY_IMAGE_KEYS } from '../data/storeCatalog';
import { ALLOWED_DETAIL_KEYS, CATEGORY_QUESTIONS } from '../data/categoryQuestions';
import type { ListingDetailKey } from '../data/categoryQuestions';
import { compressImageFile, saveListingImages } from '../lib/listingImages';
import {
  BLUEPRINT_LIMITS,
  CATEGORIES,
  CATEGORY_LABELS,
  formatPrice,
} from '../types/marketplace';
import type {
  CategoryId,
  ImageKey,
  ItemCondition,
  ListingDetails,
} from '../types/marketplace';

const MAX_PHOTOS = 4;

interface SellListingViewProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  onCreated: () => void;
}

export function SellListingView({
  user,
  onSignIn,
  onCreated,
}: SellListingViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CategoryId>('books');
  const [slideDir, setSlideDir] = useState<'right' | 'left'>('right');
  const [condition, setCondition] = useState<ItemCondition>('Good');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [campusLocation, setCampusLocation] = useState(CAMPUS_PICKUP_SPOTS[0]);
  const [description, setDescription] = useState('');
  const [details, setDetails] = useState<ListingDetails>({});
  const [negotiable, setNegotiable] = useState(true);
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const questions = CATEGORY_QUESTIONS[category] || [];

  const handleCategoryChange = (next: CategoryId) => {
    if (next === category) return;
    const prevIdx = CATEGORIES.findIndex((c) => c.id === category);
    const nextIdx = CATEGORIES.findIndex((c) => c.id === next);
    setSlideDir(nextIdx >= prevIdx ? 'right' : 'left');
    setCategory(next);
    setDetails({});
  };

  const handleDetailChange = (key: ListingDetailKey, value: string) => {
    setDetails((prev) => ({ ...prev, [key]: value }));
  };

  const processFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) {
      setError('Please choose image files (JPG, PNG, or WebP).');
      return;
    }
    const remainingSlots = MAX_PHOTOS - uploadedPhotos.length;
    if (remainingSlots <= 0) {
      setError(`You can upload up to ${MAX_PHOTOS} photos per listing.`);
      return;
    }
    const filesToProcess = incoming.slice(0, remainingSlots);
    setError('');
    setUploadingPhotos(true);
    try {
      const compressed = await Promise.all(
        filesToProcess.map((file) => compressImageFile(file, 960, 0.78))
      );
      setUploadedPhotos((prev) => [...prev, ...compressed].slice(0, MAX_PHOTOS));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process selected image.');
    } finally {
      setUploadingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setUploadedPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSetCover = (index: number) => {
    if (index === 0) return;
    setUploadedPhotos((prev) => {
      const selected = prev[index];
      if (!selected) return prev;
      return [selected, ...prev.filter((_, idx) => idx !== index)];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) {
      await onSignIn();
      return;
    }

    const cleanTitle = title.trim().slice(0, BLUEPRINT_LIMITS.maxTitle);
    const cleanDesc = description.trim().slice(0, BLUEPRINT_LIMITS.maxDescription);
    const parsedPrice = Number(price);
    const parsedOriginal = originalPrice.trim() ? Number(originalPrice) : parsedPrice;

    if (cleanTitle.length < BLUEPRINT_LIMITS.minTitle) {
      setError('Enter a product name (at least 3 characters).');
      return;
    }
    if (uploadedPhotos.length === 0) {
      setError('Upload at least one photo of your item so buyers can inspect it.');
      return;
    }
    if (cleanDesc.length < BLUEPRINT_LIMITS.minDescription) {
      setError('Add a brief note about the condition (at least 10 characters).');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > BLUEPRINT_LIMITS.maxPrice) {
      setError('Enter a valid price between ₹1 and ₹5,00,000.');
      return;
    }
    if (!Number.isFinite(parsedOriginal) || parsedOriginal < 0 || parsedOriginal > 1000000) {
      setError('Original price / MRP must be a valid number.');
      return;
    }

    const sanitizedDetails: ListingDetails = {};
    for (const q of questions) {
      const val = (details[q.key] ?? '').trim().slice(0, BLUEPRINT_LIMITS.maxDetailValue);
      if (q.required && !val) {
        setError(`Please answer: ${q.label}`);
        return;
      }
      if (val && ALLOWED_DETAIL_KEYS.has(q.key)) {
        sanitizedDetails[q.key] = val;
      }
    }

    const fallbackKey: ImageKey = CATEGORY_IMAGE_KEYS[category]?.[0]?.key || 'books_textbooks';
    const listingId = `lst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const sellerName = (user?.displayName || user?.email?.split('@')[0] || 'Student').slice(
      0,
      BLUEPRINT_LIMITS.maxDisplayName
    );

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'listings', listingId), {
        id: listingId,
        sellerId: user!.uid,
        sellerName,
        title: cleanTitle,
        description: cleanDesc,
        category,
        condition,
        price: Math.round(parsedPrice * 100) / 100,
        originalPrice: Math.round(parsedOriginal * 100) / 100,
        campusLocation: campusLocation || 'Arrange in chat',
        imageKey: fallbackKey,
        status: 'available',
        negotiable,
        details: sanitizedDetails,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      saveListingImages(listingId, uploadedPhotos);
      setTitle('');
      setPrice('');
      setOriginalPrice('');
      setDescription('');
      setDetails({});
      setUploadedPhotos([]);
      onCreated();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `listings/${listingId}`);
      } catch (wrapped) {
        setError(parseFirestoreUserMessage(wrapped));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <LoginView
        title="Turn unused gear into cash"
        subtitle="Sign in to upload photos, share honest details, and connect directly with students ready to buy."
        onGoogleSignIn={onSignIn}
      />
    );
  }

  const answeredPreview = questions
    .map((q) => ({ label: q.label, value: (details[q.key] ?? '').trim() }))
    .filter((entry) => entry.value.length > 0);

  const previewImageKey: ImageKey = CATEGORY_IMAGE_KEYS[category]?.[0]?.key || 'books_textbooks';
  const parsedPreviewPrice = Number(price);
  const parsedPreviewOriginal = Number(originalPrice);

  return (
    <section className="animate-view-switch mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="border-b border-[#DDD3C4] pb-6">
        <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
          New Listing
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#2B241E] sm:text-3xl [text-wrap:balance]">
          List an item for fellow students
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#65594E] sm:text-[15px]">
          Add honest condition details and real photos. Buyers message you privately to agree on the meetup time and spot.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left 7 cols: Structured Listing Studio Form */}
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-7">
          {/* 1. Category Switcher */}
          <div className="editorial-card p-5 sm:p-6">
            <p className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              01 · Category *
            </p>
            <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]/80 p-1.5">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleCategoryChange(c.id)}
                    className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold ${
                      active
                        ? 'is-active bg-[#2F4A3A] text-[#FCF9F4] shadow-sm'
                        : 'text-[#65594E] hover:text-[#2B241E]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Core Details & Pricing */}
          <div className="editorial-card space-y-5 p-5 sm:p-6">
            <p className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              02 · Title, Condition & Price
            </p>

            <div>
              <label htmlFor="sell-title" className="text-xs font-semibold text-[#2B241E]">
                Product title *
              </label>
              <input
                id="sell-title"
                required
                minLength={BLUEPRINT_LIMITS.minTitle}
                maxLength={BLUEPRINT_LIMITS.maxTitle}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Casio fx-991EX Scientific Calculator"
                className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sell-condition" className="text-xs font-semibold text-[#2B241E]">
                  Condition *
                </label>
                <select
                  id="sell-condition"
                  required
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ItemCondition)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-3.5 py-2.5 text-sm text-[#2B241E]"
                >
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>

              <div>
                <label htmlFor="sell-spot" className="text-xs font-semibold text-[#2B241E]">
                  Preferred campus pickup spot
                </label>
                <select
                  id="sell-spot"
                  value={campusLocation}
                  onChange={(e) => setCampusLocation(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-3.5 py-2.5 text-sm text-[#2B241E]"
                >
                  {CAMPUS_PICKUP_SPOTS.map((spot) => (
                    <option key={spot} value={spot}>
                      {spot}
                    </option>
                  ))}
                  <option value="Arrange in chat">Arrange in chat</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sell-price" className="text-xs font-semibold text-[#2B241E]">
                  Asking price (₹) *
                </label>
                <input
                  id="sell-price"
                  type="number"
                  required
                  min="1"
                  max={BLUEPRINT_LIMITS.maxPrice}
                  step="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="650"
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 font-mono text-sm text-[#2B241E]"
                />
              </div>
              <div>
                <label htmlFor="sell-orig" className="text-xs font-semibold text-[#2B241E]">
                  Original MRP (optional)
                </label>
                <input
                  id="sell-orig"
                  type="number"
                  min="0"
                  max={1000000}
                  step="1"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="1295"
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 font-mono text-sm text-[#2B241E]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sell-desc" className="text-xs font-semibold text-[#2B241E]">
                Condition description *
              </label>
              <textarea
                id="sell-desc"
                required
                rows={3}
                minLength={BLUEPRINT_LIMITS.minDescription}
                maxLength={BLUEPRINT_LIMITS.maxDescription}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share how long you used it, why you are passing it on, and any honest notes."
                className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
              />
            </div>
          </div>

          {/* 3. Category-Specific Specs */}
          <div className="editorial-card p-5 sm:p-6">
            <p className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              03 · {CATEGORY_LABELS[category]} Details
            </p>
            <div
              key={category}
              className={`mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 ${
                slideDir === 'right' ? 'animate-category-slide-right' : 'animate-category-slide-left'
              }`}
            >
              {questions.map((q) => {
                const fieldId = `q-${category}-${q.key}`;
                return (
                  <div key={fieldId}>
                    <label htmlFor={fieldId} className="text-xs font-semibold text-[#2B241E]">
                      {q.label} {q.required ? '*' : ''}
                    </label>
                    {q.inputType === 'select' && q.options ? (
                      <select
                        id={fieldId}
                        required={q.required}
                        value={details[q.key] ?? ''}
                        onChange={(e) => handleDetailChange(q.key, e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-3.5 py-2.5 text-sm text-[#2B241E]"
                      >
                        <option value="">Select an option</option>
                        {q.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={fieldId}
                        type="text"
                        required={q.required}
                        maxLength={BLUEPRINT_LIMITS.maxDetailValue}
                        value={details[q.key] ?? ''}
                        onChange={(e) => handleDetailChange(q.key, e.target.value)}
                        placeholder={q.placeholder || ''}
                        className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Photo Upload */}
          <div className="editorial-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
                  04 · Product Photos *
                </p>
                <p className="mt-1 text-xs text-[#65594E]">
                  Upload up to {MAX_PHOTOS} real photos. First photo is the cover.
                </p>
              </div>
              <span className="font-mono text-xs text-[#86786A] tabular-nums">
                {uploadedPhotos.length}/{MAX_PHOTOS}
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void processFiles(e.target.files);
              }}
            />

            {uploadedPhotos.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files) void processFiles(e.dataTransfer.files);
                }}
                className={`mt-4 flex h-32 w-full items-center justify-center gap-4 rounded-xl border-2 border-dashed px-5 text-left transition-all duration-200 sm:h-36 ${
                  dragActive
                    ? 'border-[#2F4A3A] bg-[#E9EFEA]/70'
                    : 'border-[#C7B9A5] bg-[#F4EFE6]/65 hover:border-[#2F4A3A] hover:bg-[#E9EFEA]/45'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DDD3C4] bg-[#FCF9F4] text-[#2F4A3A] shadow-sm">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#2B241E]">
                    {uploadingPhotos ? 'Preparing photos...' : 'Choose or drop photos'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#86786A]">
                    JPG, PNG, or WebP · Max {MAX_PHOTOS} images
                  </p>
                </div>
              </button>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {uploadedPhotos.map((src, idx) => (
                  <div
                    key={`upload-${idx}`}
                    className={`group relative h-20 w-20 overflow-hidden rounded-xl border-2 sm:h-24 sm:w-24 ${
                      idx === 0 ? 'border-[#2F4A3A]' : 'border-[#DDD3C4]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSetCover(idx)}
                      title={idx === 0 ? 'Cover photo' : 'Make cover photo'}
                      className="h-full w-full"
                    >
                      <img
                        src={src}
                        alt={`Uploaded photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                    {idx === 0 && (
                      <span className="pointer-events-none absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-[#2B241E]/85 px-1.5 py-0.5 text-[9px] font-medium text-[#FCF9F4]">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() => handleRemovePhoto(idx)}
                      className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2B241E]/85 text-white hover:bg-[#8E352E]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {uploadedPhotos.length < MAX_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-20 w-20 flex-col items-center justify-center rounded-xl border border-dashed border-[#C7B9A5] bg-[#F4EFE6] text-[#65594E] transition-colors hover:border-[#2F4A3A] hover:text-[#2F4A3A] sm:h-24 sm:w-24"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span className="mt-1 text-[10px] font-medium">Add photo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 5. Offers & Submit */}
          <div className="editorial-card p-5 sm:p-6">
            <ToggleSwitch
              id="sell-negotiable-toggle"
              checked={negotiable}
              onChange={setNegotiable}
              label="Open to fair offers in chat"
              description="Lets buyers propose a counter-offer inside private messaging."
            />
            <p className="mt-3.5 border-t border-[#ECE4D7] pt-3.5 text-xs leading-relaxed text-[#65594E]">
              Your phone number stays private. You can toggle the status between <strong>Available</strong> and <strong>Sold</strong> anytime in Account.
            </p>
          </div>

          {error && (
            <p className="rounded-xl border border-[#8E352E]/30 bg-[#8E352E]/6 px-4 py-3 text-xs font-medium text-[#8E352E]">
              {error}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || uploadingPhotos}
              className="btn-kinetic min-h-[46px] w-full rounded-xl bg-[#2F4A3A] px-8 py-3 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:opacity-50 sm:w-auto"
            >
              {submitting ? 'Publishing...' : 'Publish listing'}
            </button>
          </div>
        </form>

        {/* Right 5 cols: Live Sticky Listing Preview Card */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:col-span-5">
          <div className="editorial-card p-5 sm:p-6">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#8C6A43] uppercase">
              Live Card Preview
            </p>

            <div className="mt-4 overflow-hidden rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4]">
              <div className="p-3 pb-0">
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#ECE4D7] bg-[#ECE4D7]">
                  <ProductMedia
                    imageKey={previewImageKey}
                    imageUrl={uploadedPhotos[0]}
                    alt={title || 'Listing preview'}
                    className="h-full w-full"
                  />
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between text-xs text-[#65594E]">
                  <span>
                    {CATEGORY_LABELS[category]} · {condition}
                  </span>
                  <span className="font-semibold text-[#2B5B3F]">Available</span>
                </div>
                <p className="mt-1.5 line-clamp-1 font-display text-lg font-semibold text-[#2B241E]">
                  {title.trim() || 'Your item title will appear here'}
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-[#86786A]">
                  <span>{user.displayName || 'You'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-[#8C6A43]" />
                    {campusLocation}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-[#ECE4D7] pt-3">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-base font-semibold tabular-nums text-[#2B241E]">
                      {Number.isFinite(parsedPreviewPrice) && parsedPreviewPrice > 0
                        ? formatPrice(parsedPreviewPrice)
                        : '₹0'}
                    </span>
                    {Number.isFinite(parsedPreviewOriginal) &&
                      parsedPreviewOriginal > parsedPreviewPrice && (
                        <span className="font-mono text-xs tabular-nums text-[#86786A] line-through">
                          {formatPrice(parsedPreviewOriginal)}
                        </span>
                      )}
                  </div>
                  {negotiable && (
                    <span className="text-[11px] text-[#86786A]">Open to offers</span>
                  )}
                </div>
              </div>
            </div>

            {answeredPreview.length > 0 && (
              <div className="mt-5 border-t border-[#ECE4D7] pt-4">
                <p className="text-xs font-semibold text-[#2B241E]">Specification summary</p>
                <dl className="mt-2 divide-y divide-[#ECE4D7] text-xs">
                  {answeredPreview.map((entry) => (
                    <div key={entry.label} className="flex justify-between gap-3 py-1.5">
                      <dt className="text-[#86786A]">{entry.label}</dt>
                      <dd className="text-right font-medium text-[#2B241E]">{entry.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6]/85 p-5">
            <p className="text-xs font-semibold text-[#2B241E]">Before you publish</p>
            <ul className="mt-3 space-y-2 text-xs text-[#65594E]">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F4A3A]" />
                <span>Clear daylight photos build trust quickly.</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F4A3A]" />
                <span>Mention any wear or missing accessories upfront.</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F4A3A]" />
                <span>Keep handoffs at public campus spots during daytime.</span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
}
