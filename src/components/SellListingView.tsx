import { useRef, useState } from 'react';
import { ImagePlus, Star, Upload, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { LoginView } from './LoginView';
import { CATEGORY_IMAGE_KEYS } from '../data/storeCatalog';
import { ALLOWED_DETAIL_KEYS, CATEGORY_QUESTIONS } from '../data/categoryQuestions';
import type { ListingDetailKey } from '../data/categoryQuestions';
import { DEMO_USER_ID } from '../data/demoMarketplace';
import { compressImageFile, saveListingImages } from '../lib/listingImages';
import { BLUEPRINT_LIMITS, CATEGORIES, CATEGORY_LABELS } from '../types/marketplace';
import type {
  CategoryId,
  ImageKey,
  ItemCondition,
  ListingDetails,
  StudentListing,
  UserProfile,
} from '../types/marketplace';

const MAX_PHOTOS = 4;

interface SellListingViewProps {
  user: User | null;
  isDemo?: boolean;
  demoProfile?: UserProfile | null;
  onSignIn: () => Promise<void>;
  onEnterDemo?: (name: string, email: string) => void;
  onCreateDemoListing?: (listing: StudentListing) => void;
  onCreated: () => void;
}

export function SellListingView({
  user,
  isDemo = false,
  demoProfile,
  onSignIn,
  onEnterDemo,
  onCreateDemoListing,
  onCreated,
}: SellListingViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CategoryId>('books');
  const [condition, setCondition] = useState<ItemCondition>('Good');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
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

    if (!user && !isDemo) {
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

    // Required schema key used only as fallback if local image cache is unavailable
    const fallbackKey: ImageKey = CATEGORY_IMAGE_KEYS[category]?.[0]?.key || 'books_textbooks';

    if (isDemo) {
      const demoId = `sample-demo-${Date.now()}`;
      saveListingImages(demoId, uploadedPhotos);
      const demoListing: StudentListing = {
        id: demoId,
        sellerId: DEMO_USER_ID,
        sellerName: (demoProfile?.displayName || 'Aarav Sharma').slice(
          0,
          BLUEPRINT_LIMITS.maxDisplayName
        ),
        title: cleanTitle,
        description: cleanDesc,
        category,
        condition,
        price: Math.round(parsedPrice * 100) / 100,
        originalPrice: Math.round(parsedOriginal * 100) / 100,
        campusLocation: 'Arrange in chat',
        imageKey: fallbackKey,
        imageUrls: uploadedPhotos,
        status: 'available',
        negotiable,
        details: sanitizedDetails,
      };
      onCreateDemoListing?.(demoListing);
      setTitle('');
      setPrice('');
      setOriginalPrice('');
      setDescription('');
      setDetails({});
      setUploadedPhotos([]);
      onCreated();
      return;
    }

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
        campusLocation: 'Arrange in chat',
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

  if (!user && !isDemo) {
    return (
      <LoginView
        title="Turn unused gear into cash"
        subtitle="Sign in to upload photos, share honest details, and connect directly with students ready to buy."
        onGoogleSignIn={onSignIn}
        onEnterDemo={onEnterDemo || (() => {})}
      />
    );
  }

  const answeredPreview = questions
    .map((q) => ({ label: q.label, value: (details[q.key] ?? '').trim() }))
    .filter((entry) => entry.value.length > 0);

  return (
    <section className="animate-view-switch mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium tracking-wide text-[#8C6A43]">
          {isDemo ? 'New listing · Demo mode' : 'New listing'}
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#2B241E] sm:text-3xl [text-wrap:balance]">
          List an item for sale
        </h1>
        <p className="mt-2 text-sm text-[#65594E] sm:text-[15px]">
          Add clear photos and straightforward details. Buyers message you privately to settle the meetup time and spot.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 grid grid-cols-1 gap-8 lg:mt-10 lg:grid-cols-12 lg:gap-10"
      >
        {/* Left: Core listing details + category Q&A */}
        <div className="space-y-6 lg:col-span-7">
          {/* Category switcher with smooth selection depth */}
          <div>
            <p className="text-xs font-medium text-[#2B241E]">Category *</p>
            <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[#DDD3C4] bg-[#ECE4D7] p-1.5">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleCategoryChange(c.id)}
                    className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium ${
                      active
                        ? 'bg-[#2F4A3A] text-[#FCF9F4] shadow-[0_3px_8px_-3px_rgba(47,74,58,0.45)]'
                        : 'text-[#65594E] hover:bg-[#FCF9F4]/60 hover:text-[#2B241E]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="sell-title" className="text-xs font-medium text-[#2B241E]">
                Product name *
              </label>
              <input
                id="sell-title"
                required
                minLength={BLUEPRINT_LIMITS.minTitle}
                maxLength={BLUEPRINT_LIMITS.maxTitle}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Hero Ranger Cycle, Casio fx-991EX, Denim Jacket"
                className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="sell-condition" className="text-xs font-medium text-[#2B241E]">
                  Condition *
                </label>
                <select
                  id="sell-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ItemCondition)}
                  className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
                >
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>
              <div>
                <label htmlFor="sell-price" className="text-xs font-medium text-[#2B241E]">
                  Price (₹) *
                </label>
                <input
                  id="sell-price"
                  type="number"
                  step="1"
                  min="1"
                  max={BLUEPRINT_LIMITS.maxPrice}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="1200"
                  className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 font-mono text-sm text-[#2B241E]"
                />
              </div>
              <div>
                <label htmlFor="sell-orig-price" className="text-xs font-medium text-[#2B241E]">
                  Original MRP (optional)
                </label>
                <input
                  id="sell-orig-price"
                  type="number"
                  step="1"
                  min="0"
                  max="1000000"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="2500"
                  className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 font-mono text-sm text-[#2B241E]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sell-desc" className="text-xs font-medium text-[#2B241E]">
                Condition description *
              </label>
              <textarea
                id="sell-desc"
                rows={4}
                required
                minLength={BLUEPRINT_LIMITS.minDescription}
                maxLength={BLUEPRINT_LIMITS.maxDescription}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Note any wear, marks, included accessories, or why you are passing it on."
                className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
              />
            </div>
          </div>

          {/* Animated category-specific questions */}
          <div
            key={category}
            className="animate-tab-panel rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] p-5 shadow-[0_10px_24px_-16px_rgba(43,36,30,0.12)]"
          >
            <div className="mb-4 border-b border-[#ECE4D7] pb-3">
              <h2 className="font-display text-lg font-semibold text-[#2B241E]">
                {CATEGORY_LABELS[category]} details
              </h2>
              <p className="mt-0.5 text-xs text-[#65594E]">
                Shown neatly inside your listing so buyers get the facts up front.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {questions.map((q) => {
                const fieldId = `sell-q-${q.key}`;
                return (
                  <div
                    key={q.key}
                    className={
                      q.key === 'accessories' || q.key === 'defects' || q.key === 'tyresBrakes'
                        ? 'sm:col-span-2'
                        : ''
                    }
                  >
                    <label htmlFor={fieldId} className="text-xs font-medium text-[#2B241E]">
                      {q.label} {q.required ? '*' : ''}
                    </label>
                    {q.inputType === 'select' && q.options ? (
                      <select
                        id={fieldId}
                        required={q.required}
                        value={details[q.key] ?? ''}
                        onChange={(e) => handleDetailChange(q.key, e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#F4EFE6] px-3 py-2.5 text-sm text-[#2B241E]"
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
                        className="mt-1.5 w-full rounded-lg border border-[#DDD3C4] bg-[#F4EFE6] px-3 py-2.5 text-sm text-[#2B241E]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#2B241E]">
            <input
              type="checkbox"
              checked={negotiable}
              onChange={(e) => setNegotiable(e.target.checked)}
              className="h-4 w-4 rounded border-[#C7B9A5] accent-[#2F4A3A]"
            />
            Open to fair offers in chat
          </label>

          {error && (
            <p className="rounded-lg border border-[#8E352E]/30 bg-[#8E352E]/6 px-3.5 py-2.5 text-xs font-medium text-[#8E352E]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || uploadingPhotos}
            className="btn-kinetic w-full rounded-lg bg-[#2F4A3A] px-6 py-3 text-sm font-medium text-white hover:bg-[#23382C] disabled:opacity-50 sm:w-auto"
          >
            {submitting ? 'Publishing...' : 'Publish listing'}
          </button>
        </div>

        {/* Right: Real Product Photo Upload & Uploaded Preview */}
        <div className="space-y-5 lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] p-5 shadow-[0_12px_28px_-16px_rgba(43,36,30,0.14)]">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#2B241E]">
                Product photos *
              </p>
              <span className="font-mono text-xs text-[#86786A] tabular-nums">
                {uploadedPhotos.length}/{MAX_PHOTOS}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#65594E]">
              Upload clear pictures of your actual item. The first photo becomes the cover.
            </p>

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

            {/* Primary uploaded photo preview or empty upload dropzone */}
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
                className={`mt-4 flex aspect-[4/3] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-all duration-200 ${
                  dragActive
                    ? 'border-[#2F4A3A] bg-[#E9EFEA]/70 scale-[1.01]'
                    : 'border-[#C7B9A5] bg-[#F4EFE6]/70 hover:border-[#2F4A3A] hover:bg-[#E9EFEA]/45'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#DDD3C4] bg-[#FCF9F4] text-[#2F4A3A] shadow-sm">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#2B241E]">
                  {uploadingPhotos ? 'Preparing photos...' : 'Upload product photos'}
                </p>
                <p className="mt-1 text-xs text-[#86786A]">
                  Tap to browse or drag images here (up to {MAX_PHOTOS})
                </p>
              </button>
            ) : (
              <div className="mt-4 space-y-3">
                {/* Main preview of first uploaded photo */}
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7] shadow-sm">
                  <img
                    src={uploadedPhotos[0]}
                    alt="Cover preview"
                    className="h-full w-full object-cover animate-tab-panel"
                  />
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded bg-[#2B241E]/80 px-2 py-0.5 text-[11px] font-medium text-[#FCF9F4] backdrop-blur-sm">
                    <Star className="h-3 w-3 fill-current" />
                    Cover photo
                  </span>
                  <button
                    type="button"
                    aria-label="Remove cover photo"
                    onClick={() => handleRemovePhoto(0)}
                    className="btn-ghost-kinetic absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DDD3C4] bg-[#FCF9F4]/95 text-[#2B241E] hover:text-[#8E352E]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Thumbnail strip + add more button */}
                <div className="grid grid-cols-4 gap-2">
                  {uploadedPhotos.map((src, idx) => (
                    <div
                      key={`upload-${idx}`}
                      className={`group relative aspect-square overflow-hidden rounded-lg border-2 ${
                        idx === 0 ? 'border-[#2F4A3A]' : 'border-[#DDD3C4]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSetCover(idx)}
                        title={idx === 0 ? 'Cover photo' : 'Make cover photo'}
                        className="h-full w-full"
                      >
                        <img src={src} alt={`Uploaded photo ${idx + 1}`} className="h-full w-full object-cover" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove photo ${idx + 1}`}
                        onClick={() => handleRemovePhoto(idx)}
                        className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2B241E]/80 text-white opacity-90 hover:bg-[#8E352E]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  {uploadedPhotos.length < MAX_PHOTOS && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex aspect-square flex-col items-center justify-center rounded-lg border border-dashed border-[#C7B9A5] bg-[#F4EFE6] text-[#65594E] transition-colors hover:border-[#2F4A3A] hover:text-[#2F4A3A]"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <span className="mt-1 text-[10px] font-medium">Add</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {answeredPreview.length > 0 && (
            <div className="animate-tab-panel rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] p-4 shadow-[0_8px_20px_-14px_rgba(43,36,30,0.1)]">
              <p className="text-xs font-semibold text-[#2B241E]">Listing summary</p>
              <dl className="mt-2.5 divide-y divide-[#ECE4D7] text-xs">
                {answeredPreview.map((entry) => (
                  <div key={entry.label} className="flex justify-between gap-3 py-1.5">
                    <dt className="text-[#86786A]">{entry.label}</dt>
                    <dd className="text-right font-medium text-[#2B241E]">{entry.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <p className="px-1 text-xs leading-relaxed text-[#65594E]">
            Meetup times and spots are arranged inside chat. Your phone number stays private, and you can switch the listing between <strong>Available</strong> and <strong>Sold</strong> anytime in Account.
          </p>
        </div>
      </form>
    </section>
  );
}
