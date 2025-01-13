import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/lib/toast-context';
import { handleError } from '@/lib/handle-error';

interface AddTrilovationProps {
  ticoonId: string;
  onSuccess?: () => void;
}

export function AddTrilovation({ ticoonId, onSuccess }: AddTrilovationProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dailyCost, setDailyCost] = useState('');
  const [ownershipPercentage, setOwnershipPercentage] = useState('100');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Create the Trilovation
      const { data: trilovation, error: trilovationError } = await supabase
        .from('trilovations')
        .insert({
          name,
          description,
          daily_cost: parseFloat(dailyCost),
          current_funds: 0,
          total_revenue: 0
        })
        .select()
        .single();

      if (trilovationError) throw trilovationError;

      // Create the TiCoon-Trilovation relationship
      const { error: relationshipError } = await supabase
        .from('ticoon_trilovations')
        .insert({
          ticoon_id: ticoonId,
          trilovation_id: trilovation.id,
          ownership_percentage: parseFloat(ownershipPercentage)
        });

      if (relationshipError) throw relationshipError;

      // Reset form
      setName('');
      setDescription('');
      setDailyCost('');
      setOwnershipPercentage('100');
      onSuccess?.();
      
      showToast({
        title: 'Success',
        description: 'Trilovation created successfully',
        variant: 'default'
      });
    } catch (error) {
      console.error('Error creating Trilovation:', error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-gray-700">
          Name
        </label>
        <input
          type="text"
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-green-500 focus:ring-green-500"
        />
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-gray-700">
          Description
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-green-500 focus:ring-green-500"
        />
      </div>

      <div>
        <label htmlFor="dailyCost" className="block text-sm font-medium text-gray-700">
          Daily Cost ($)
        </label>
        <input
          type="number"
          id="dailyCost"
          value={dailyCost}
          onChange={(e) => setDailyCost(e.target.value)}
          required
          min="0"
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-green-500 focus:ring-green-500"
        />
      </div>

      <div>
        <label htmlFor="ownershipPercentage" className="block text-sm font-medium text-gray-700">
          Ownership Percentage
        </label>
        <input
          type="number"
          id="ownershipPercentage"
          value={ownershipPercentage}
          onChange={(e) => setOwnershipPercentage(e.target.value)}
          required
          min="0"
          max="100"
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-green-500 focus:ring-green-500"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
      >
        {isSubmitting ? 'Creating...' : 'Create Trilovation'}
      </button>
    </form>
  );
} 