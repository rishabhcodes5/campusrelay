import { useRef, useState } from 'react';
import { Check, ImagePlus, Lock, MapPin, Star, Upload, X } from 'lucide-react';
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
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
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

  const handleCategorySelect = (value: string) => {
    if (value === '__other__') {
      setUseCustomCategory(true);
      if (category !== 'dorm') {
        setSlideDir('right');
        setCategory('dorm');
        setDetails({});
      }
      return;
    }
    const next = value as CategoryId;
    setUseCustomCategory(false);
    setCustomCategory('');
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

    const cleanCustomCategory = customCategory.trim().slice(0, BLUEPRINT_LIMITS.maxDetailValue);
    if (useCustomCategory && !cleanCustomCategory) {
      setError('Please enter your category name.');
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
    if (useCustomCategory && cleanCustomCategory && ALLOWED_DETAIL_KEYS.has('brandType')) {
      const existingBrand = sanitizedDetails.brandType;
      sanitizedDetails.brandType = existingBrand
        ? `${cleanCustomCategory} · ${existingBrand}`.slice(0, BLUEPRINT_LIMITS.maxDetailValue)
        : cleanCustomCategory;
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
      setUseCustomCategory(false);
      setCustomCategory('');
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
  const previewSavings =
    Number.isFinite(parsedPreviewPrice) &&
    Number.isFinite(parsedPreviewOriginal) &&
    parsedPreviewOriginal > parsedPreviewPrice &&
    parsedPreviewPrice > 0
      ? Math.round(((parsedPreviewOriginal - parsedPreviewPrice) / parsedPreviewOriginal) * 100)
      : 0;

  const displayCategoryLabel = useCustomCategory
    ? customCategory.trim() || 'Other'
    : CATEGORY_LABELS[category];

  return (
    <section className="animate-view-switch mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left 7 cols: Single Solid Unified Listing Form */}
        <form
          onSubmit={handleSubmit}
          className="divide-y divide-[#ECE4D7] rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_14px_32px_-20px_rgba(43,36,30,0.16)] lg:col-span-7"
        >
          {/* 01. Category, Title, Condition & Pricing */}
          <div className="space-y-5 p-6 sm:p-8">
            <div>
              <h1 className="font-display text-xl font-semibold text-[#2B241E] sm:text-2xl">
                01. Category, title & price
              </h1>
              <p className="mt-0.5 text-xs text-[#65594E]">
                Choose a category (or enter your own) and keep the title specific.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sell-category" className="text-xs font-semibold text-[#2B241E]">
                  Category *
                </label>
                <select
                  id="sell-category"
                  value={useCustomCategory ? '__other__' : category}
                  onChange={(e) => handleCategorySelect(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-3.5 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="__other__">Other (enter your own)</option>
                </select>
              </div>

              {useCustomCategory && (
                <div>
                  <label htmlFor="sell-custom-category" className="text-xs font-semibold text-[#2B241E]">
                    Your category *
                  </label>
                  <input
                    id="sell-custom-category"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.maxDetailValue}
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="e.g., Musical Instruments, Sports Gear"
                    className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-4 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
                  />
                </div>
              )}
            </div>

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
                className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-4 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sell-condition" className="text-xs font-semibold text-[#2B241E]">
                  Condition *
                </label>
                <select
                  id="sell-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ItemCondition)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-3.5 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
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
                  className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-3.5 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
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
                  Asking price *
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#86786A]">
                    ₹
                  </span>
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
                    className="w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] py-2.5 pr-4 pl-8 font-mono text-sm text-[#2B241E] tabular-nums transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="sell-orig" className="text-xs font-semibold text-[#2B241E]">
                  Original MRP <span className="font-normal text-[#86786A]">(optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#86786A]">
                    ₹
                  </span>
                  <input
                    id="sell-orig"
                    type="number"
                    min="0"
                    max={1000000}
                    step="1"
                    value={originalPrice}
                    onChange={(e) => setOriginalPrice(e.target.value)}
                    placeholder="1295"
                    className="w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] py-2.5 pr-4 pl-8 font-mono text-sm text-[#2B241E] tabular-nums transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="sell-desc" className="text-xs font-semibold text-[#2B241E]">
                  Condition description *
                </label>
                <span className="font-mono text-[11px] text-[#86786A] tabular-nums">
                  {description.length}/{BLUEPRINT_LIMITS.maxDescription}
                </span>
              </div>
              <textarea
                id="sell-desc"
                required
                rows={3}
                minLength={BLUEPRINT_LIMITS.minDescription}
                maxLength={BLUEPRINT_LIMITS.maxDescription}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share how long you used it, why you are passing it on, and any honest notes."
                className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-4 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
              />
            </div>
          </div>

          {/* 02. Category-Specific Specs */}
          <div className="p-6 sm:p-8">
            <h2 className="font-display text-lg font-semibold text-[#2B241E]">
              02. {displayCategoryLabel} specifications
            </h2>
            <p className="mt-0.5 text-xs text-[#65594E]">
              Helps fellow students compare edition, size, or model specs at a glance.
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
                        className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-3.5 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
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
                        className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-4 py-2.5 text-sm text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 03. Product Photos */}
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#2B241E]">
                  03. Product photos *
                </h2>
                <p className="mt-0.5 text-xs text-[#65594E]">
                  Upload up to {MAX_PHOTOS} real photos. Tap any photo to set it as your cover.
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#2F4A3A] tabular-nums">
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
                className={`mt-4 flex h-36 w-full items-center justify-center gap-4 rounded-xl border-2 border-dashed px-5 text-left transition-all duration-200 ${
                  dragActive
                    ? 'border-[#2F4A3A] bg-[#E9EFEA]'
                    : 'border-[#C7B9A5] bg-[#F7F3EC] hover:border-[#2F4A3A] hover:bg-[#E9EFEA]/55'
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DDD3C4] bg-[#FCF9F4] text-[#2F4A3A] shadow-sm">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#2B241E]">
                    {uploadingPhotos ? 'Preparing photos...' : 'Choose or drop photos here'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#65594E]">
                    JPG, PNG, or WebP · Natural daylight photos get replies faster
                  </p>
                </div>
              </button>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {uploadedPhotos.map((src, idx) => (
                  <div
                    key={`upload-${idx}`}
                    className={`group relative aspect-[4/3] overflow-hidden rounded-xl border-2 bg-[#ECE4D7] ${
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
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded bg-[#2B241E]/85 px-1.5 py-0.5 text-[10px] font-medium text-[#FCF9F4]">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() => handleRemovePhoto(idx)}
                      className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#2B241E]/85 text-white hover:bg-[#8E352E]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {uploadedPhotos.length < MAX_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C7B9A5] bg-[#F7F3EC] text-[#65594E] transition-colors hover:border-[#2F4A3A] hover:text-[#2F4A3A]"
                  >
                    <ImagePlus className="h-5 w-5" />
                    <span className="mt-1.5 text-xs font-medium">Add photo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 04. Pricing Negotiation & Submit */}
          <div className="space-y-5 p-6 sm:p-8">
            <ToggleSwitch
              id="sell-negotiable-toggle"
              checked={negotiable}
              onChange={setNegotiable}
              label="Open to fair offers in chat"
              description="Lets buyers propose a counter-offer inside private messaging."
            />

            {error && (
              <p className="rounded-xl border border-[#8E352E]/30 bg-[#8E352E]/8 px-4 py-3 text-xs font-medium text-[#8E352E]">
                {error}
              </p>
            )}

            <div className="flex flex-col items-start justify-between gap-4 border-t border-[#ECE4D7] pt-5 sm:flex-row sm:items-center">
              <p className="flex items-center gap-1.5 text-xs text-[#65594E]">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#2F4A3A]" />
                <span>Your phone number stays hidden at all times.</span>
              </p>
              <button
                type="submit"
                disabled={submitting || uploadingPhotos}
                className="btn-kinetic min-h-[46px] w-full whitespace-nowrap rounded-xl bg-[#2F4A3A] px-8 py-3 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:opacity-50 sm:w-auto"
              >
                {submitting ? 'Publishing...' : 'Publish listing'}
              </button>
            </div>
          </div>
        </form>

        {/* Right 5 cols: Solid Sticky Live Listing Preview */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:col-span-5">
          <div className="rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] p-5 shadow-[0_14px_32px_-20px_rgba(43,36,30,0.16)] sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-[0.12em] text-[#8C6A43] uppercase">
                Live Shop Preview
              </p>
              <span className="text-xs font-medium text-[#65594E]">
                How buyers see your card
              </span>
            </div>

            <div className="mt-4 overflow-hidden rounded-[18px] border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_10px_24px_-16px_rgba(43,36,30,0.18)]">
              <div className="p-3 pb-0">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#ECE4D7] bg-[#ECE4D7]">
                  <ProductMedia
                    imageKey={previewImageKey}
                    imageUrl={uploadedPhotos[0]}
                    alt={title || 'Listing preview'}
                    className="h-full w-full"
                  />
                  {uploadedPhotos.length > 1 && (
                    <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-md bg-[#2B241E]/80 px-2 py-0.5 font-mono text-[11px] font-medium text-[#FCF9F4] tabular-nums">
                      {uploadedPhotos.length} photos
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-[#65594E]">
                  <span>
                    {displayCategoryLabel} · {condition}
                  </span>
                  <span className="font-semibold text-[#2B5B3F]">Available</span>
                </div>
                <p className="mt-2 line-clamp-1 font-display text-lg font-semibold text-[#2B241E]">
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
                <div className="mt-3.5 flex items-baseline justify-between border-t border-[#ECE4D7] pt-3">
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
                  {previewSavings >= 10 ? (
                    <span className="font-mono text-[11px] font-medium text-[#2F4A3A] tabular-nums">
                      {previewSavings}% off MRP
                    </span>
                  ) : negotiable ? (
                    <span className="text-[11px] text-[#86786A]">Open to offers</span>
                  ) : null}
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

            <div className="mt-5 border-t border-[#ECE4D7] pt-4">
              <p className="text-xs font-semibold text-[#2B241E]">Before you publish</p>
              <ul className="mt-2.5 space-y-2 text-xs text-[#65594E]">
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
                  <span>Toggle Available or Sold anytime from Account.</span>
                </li>
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
