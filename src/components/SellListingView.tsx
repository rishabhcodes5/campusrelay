import { useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { ProductMedia } from './ProductMedia';
import { CAMPUS_PICKUP_SPOTS, CATEGORY_IMAGE_KEYS } from '../data/storeCatalog';
import { BLUEPRINT_LIMITS, CATEGORIES } from '../types/marketplace';
import type { CategoryId, ImageKey, ItemCondition } from '../types/marketplace';

interface SellListingViewProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  onCreated: () => void;
}

export function SellListingView({ user, onSignIn, onCreated }: SellListingViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CategoryId>('books');
  const [condition, setCondition] = useState<ItemCondition>('Good');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [campusLocation, setCampusLocation] = useState(CAMPUS_PICKUP_SPOTS[1]);
  const [imageKey, setImageKey] = useState<ImageKey>('books_textbooks');
  const [description, setDescription] = useState('');
  const [negotiable, setNegotiable] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleCategoryChange = (next: CategoryId) => {
    setCategory(next);
    const presets = CATEGORY_IMAGE_KEYS[next];
    if (presets && presets.length > 0) {
      setImageKey(presets[0].key);
    }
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
    const cleanLoc = campusLocation.trim().slice(0, BLUEPRINT_LIMITS.maxLocation);
    const parsedPrice = Number(price);
    const parsedOriginal = originalPrice.trim() ? Number(originalPrice) : parsedPrice;

    if (cleanTitle.length < BLUEPRINT_LIMITS.minTitle) {
      setError('Item title must be at least 3 characters.');
      return;
    }
    if (cleanDesc.length < BLUEPRINT_LIMITS.minDescription) {
      setError('Description must be at least 10 characters so buyers know item condition.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > BLUEPRINT_LIMITS.maxPrice) {
      setError('Enter a valid asking price between $1 and $50,000.');
      return;
    }
    if (!Number.isFinite(parsedOriginal) || parsedOriginal < 0 || parsedOriginal > 100000) {
      setError('Original price must be a valid non-negative number.');
      return;
    }

    const listingId = `lst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const sellerName = (user.displayName || user.email?.split('@')[0] || 'Campus Student').slice(
      0,
      BLUEPRINT_LIMITS.maxDisplayName
    );

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'listings', listingId), {
        id: listingId,
        sellerId: user.uid,
        sellerName,
        title: cleanTitle,
        description: cleanDesc,
        category,
        condition,
        price: Math.round(parsedPrice * 100) / 100,
        originalPrice: Math.round(parsedOriginal * 100) / 100,
        campusLocation: cleanLoc,
        imageKey,
        status: 'available',
        negotiable,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setPrice('');
      setOriginalPrice('');
      setDescription('');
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

  const presets = CATEGORY_IMAGE_KEYS[category] || [];

  return (
    <section className="mx-auto max-w-5xl px-6 py-12 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#59616B]">Student Resale</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#14181F] [text-wrap:balance]">
          List an item for fellow students
        </h1>
        <p className="mt-2 text-[15px] text-[#59616B]">
          Sell old textbooks, stationery kits, used bicycles, electronics, clothing, or dorm essentials with direct peer-to-peer messaging and campus meetup scheduling.
        </p>
      </div>

      {!user ? (
        <div className="mt-10 border border-[#E2E2DC] bg-[#FFFFFF] p-8 max-w-xl">
          <h2 className="font-display text-xl font-semibold text-[#14181F]">
            Sign in with your student account
          </h2>
          <p className="mt-2 text-sm text-[#59616B]">
            Sign in to publish listings, manage availability, and chat directly with interested buyers.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-5 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12"
        >
          <div className="space-y-5 lg:col-span-7">
            <div>
              <label htmlFor="sell-title" className="text-xs font-medium text-[#14181F]">
                Item title
              </label>
              <input
                id="sell-title"
                required
                minLength={BLUEPRINT_LIMITS.minTitle}
                maxLength={BLUEPRINT_LIMITS.maxTitle}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Trek FX1 Used Commuter Bicycle"
                className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#14181F]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sell-category" className="text-xs font-medium text-[#14181F]">
                  Category
                </label>
                <select
                  id="sell-category"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as CategoryId)}
                  className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#14181F]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sell-condition" className="text-xs font-medium text-[#14181F]">
                  Condition
                </label>
                <select
                  id="sell-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ItemCondition)}
                  className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#14181F]"
                >
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sell-price" className="text-xs font-medium text-[#14181F]">
                  Asking price ($)
                </label>
                <input
                  id="sell-price"
                  type="number"
                  step="0.01"
                  min="1"
                  max={BLUEPRINT_LIMITS.maxPrice}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="45"
                  className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm text-[#14181F]"
                />
              </div>
              <div>
                <label htmlFor="sell-orig-price" className="text-xs font-medium text-[#14181F]">
                  Original retail price (optional)
                </label>
                <input
                  id="sell-orig-price"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100000"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="90"
                  className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm text-[#14181F]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sell-location" className="text-xs font-medium text-[#14181F]">
                Preferred campus pickup spot
              </label>
              <select
                id="sell-location"
                value={campusLocation}
                onChange={(e) => setCampusLocation(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#14181F]"
              >
                {CAMPUS_PICKUP_SPOTS.map((spot) => (
                  <option key={spot} value={spot}>
                    {spot}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sell-desc" className="text-xs font-medium text-[#14181F]">
                Condition details & description
              </label>
              <textarea
                id="sell-desc"
                rows={4}
                required
                minLength={BLUEPRINT_LIMITS.minDescription}
                maxLength={BLUEPRINT_LIMITS.maxDescription}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mention edition, wear/scratches, accessories included, and when you can meet on campus."
                className="mt-1.5 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#14181F]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#14181F]">
              <input
                type="checkbox"
                checked={negotiable}
                onChange={(e) => setNegotiable(e.target.checked)}
                className="h-4 w-4 rounded border-[#CFCDC5] accent-[#1B3B5F]"
              />
              Accept price offers via peer-to-peer chat
            </label>

            {error && (
              <p className="border border-[#991B1B]/30 bg-[#991B1B]/5 px-3 py-2 text-xs text-[#991B1B]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1B3B5F] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#132C47] disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          </div>

          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-[#14181F]">Listing preview visual</p>
            <div className="mt-2 aspect-[4/3] w-full overflow-hidden border border-[#E2E2DC] bg-[#ECECE8]">
              <ProductMedia imageKey={imageKey} alt={title || 'Listing preview'} className="h-full w-full" />
            </div>

            {presets.length > 1 && (
              <div className="mt-4">
                <p className="text-xs text-[#59616B]">Choose category visual</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {presets.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setImageKey(preset.key)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        imageKey === preset.key
                          ? 'border-[#1B3B5F] bg-[#1B3B5F] text-white'
                          : 'border-[#E2E2DC] bg-[#FFFFFF] text-[#14181F]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 border-t border-[#E2E2DC] pt-4 text-xs leading-relaxed text-[#59616B]">
              No private phone numbers or emails are published on listings. Interested students contact you securely through QuadMarket Messages.
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
