import { createClient } from '@supabase/supabase-js';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';

// Load test environment variables
dotenv.config({ path: '.env.test' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase environment variables');
}

// Initialize test client with service role key
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

describe('Process Daily Costs', () => {
  let trilovationId: string;
  let ticoon1Id: string;
  let ticoon2Id: string;

  beforeAll(async () => {
    try {
      // Create test TiCoons
      const { data: ticoon1, error: error1 } = await supabase
        .from('users')
        .insert({
          email: 'test_ticoon1@test.com',
          role: 'ticoon',
          capital: 1000,
          full_name: 'Test TiCoon 1'
        })
        .select()
        .single();

      if (error1) throw error1;
      if (!ticoon1) throw new Error('Failed to create test ticoon 1');

      const { data: ticoon2, error: error2 } = await supabase
        .from('users')
        .insert({
          email: 'test_ticoon2@test.com',
          role: 'ticoon',
          capital: 1000,
          full_name: 'Test TiCoon 2'
        })
        .select()
        .single();

      if (error2) throw error2;
      if (!ticoon2) throw new Error('Failed to create test ticoon 2');

      ticoon1Id = ticoon1.id;
      ticoon2Id = ticoon2.id;

      // Create test Trilovation
      const { data: trilovation, error: error3 } = await supabase
        .from('trilovations')
        .insert({
          name: 'Test Trilovation',
          daily_cost: 100,
          current_funds: 250,
        })
        .select()
        .single();

      if (error3) throw error3;
      if (!trilovation) throw new Error('Failed to create test trilovation');

      trilovationId = trilovation.id;

      // Associate TiCoons with ownership
      const { error: error4 } = await supabase
        .from('ticoon_trilovations')
        .insert([
          {
            ticoon_id: ticoon1Id,
            trilovation_id: trilovationId,
            ownership_percentage: 60,
          },
          {
            ticoon_id: ticoon2Id,
            trilovation_id: trilovationId,
            ownership_percentage: 40,
          },
        ]);

      if (error4) throw error4;
    } catch (error) {
      console.error('Setup failed:', error);
      throw error;
    }
  });

  afterAll(async () => {
    // Cleanup test data
    await supabase.from('cost_records').delete().eq('trilovation_id', trilovationId);
    await supabase.from('ticoon_trilovations').delete().eq('trilovation_id', trilovationId);
    await supabase.from('trilovations').delete().eq('id', trilovationId);
    await supabase.from('users').delete().in('id', [ticoon1Id, ticoon2Id]);
  });

  it('should process normal cost when funds are sufficient', async () => {
    const testDate = '2024-03-22'; // Friday
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: trilovationId,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Check trilovation funds
    const { data: trilovation } = await supabase
      .from('trilovations')
      .select('current_funds')
      .eq('id', trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(150);

    // Check cost record
    const { data: costRecords } = await supabase
      .from('cost_records')
      .select()
      .eq('trilovation_id', trilovationId)
      .eq('deduction_date', testDate);

    expect(costRecords).toHaveLength(1);
    expect(costRecords![0].amount).toBe(100);
  });

  it('should skip processing on weekends', async () => {
    const weekendDate = '2024-03-23'; // Saturday
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: trilovationId,
      p_amount: 100,
      p_date: weekendDate,
    });

    expect(error).toBeNull();

    // Check trilovation funds remained unchanged
    const { data: trilovation } = await supabase
      .from('trilovations')
      .select('current_funds')
      .eq('id', trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(150);

    // Check no cost record was created
    const { data: costRecords } = await supabase
      .from('cost_records')
      .select()
      .eq('trilovation_id', trilovationId)
      .eq('deduction_date', weekendDate);

    expect(costRecords).toHaveLength(0);
  });

  it('should handle insufficient funds by distributing shortfall to TiCoons', async () => {
    const testDate = '2024-03-25'; // Monday
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: trilovationId,
      p_amount: 200,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Check trilovation funds are zero
    const { data: trilovation } = await supabase
      .from('trilovations')
      .select('current_funds')
      .eq('id', trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(0);

    // Check TiCoons capital deduction
    const { data: ticoons } = await supabase
      .from('users')
      .select('id, capital')
      .in('id', [ticoon1Id, ticoon2Id]);

    const ticoon1 = ticoons!.find(t => t.id === ticoon1Id);
    const ticoon2 = ticoons!.find(t => t.id === ticoon2Id);

    // Shortfall was 50, split 60/40
    expect(ticoon1?.capital).toBe(970); // 1000 - (50 * 0.6)
    expect(ticoon2?.capital).toBe(980); // 1000 - (50 * 0.4)

    // Check cost records - should have two records:
    // 1. The initial funds usage (150)
    // 2. The shortfall amount (50)
    const { data: costRecords } = await supabase
      .from('cost_records')
      .select()
      .eq('trilovation_id', trilovationId)
      .eq('deduction_date', testDate);

    expect(costRecords).toHaveLength(2);
    
    // Sort by amount to check both records
    const sortedRecords = costRecords!.sort((a, b) => b.amount - a.amount);
    expect(sortedRecords[0].amount).toBe(150); // Regular cost from funds
    expect(sortedRecords[1].amount).toBe(50);  // Shortfall amount
  });

  it('should reject negative cost amounts', async () => {
    const testDate = '2024-03-26';
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: trilovationId,
      p_amount: -100,
      p_date: testDate,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain('Amount must not be negative');
  });

  it('should handle zero cost amount', async () => {
    const testDate = '2024-03-26';
    const initialFunds = 1000;
    
    // Reset trilovation funds
    await supabase
      .from('trilovations')
      .update({ current_funds: initialFunds })
      .eq('id', trilovationId);
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: trilovationId,
      p_amount: 0,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Verify funds remained unchanged
    const { data: trilovation } = await supabase
      .from('trilovations')
      .select('current_funds')
      .eq('id', trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(initialFunds);
  });

  it('should handle non-existent trilovation ID', async () => {
    const testDate = '2024-03-26';
    const nonExistentId = '00000000-0000-0000-0000-000000000000';
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: nonExistentId,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain('trilovation not found');
  });

  it('should handle trilovation with no associated TiCoons', async () => {
    const testDate = '2024-03-26';
    
    // Create a new trilovation without any TiCoon associations
    const { data: orphanedTrilovation } = await supabase
      .from('trilovations')
      .insert({
        name: 'Orphaned Trilovation',
        daily_cost: 100,
        current_funds: 50,
      })
      .select()
      .single();

    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: orphanedTrilovation!.id,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain('No associated TiCoons found for trilovation');

    // Cleanup
    await supabase
      .from('trilovations')
      .delete()
      .eq('id', orphanedTrilovation!.id);
  });

  it('should maintain state consistency over multiple days', async () => {
    // Reset state for this multi-day test
    await supabase.from('cost_records').delete().eq('trilovation_id', trilovationId);
    await supabase.from('trilovations').update({ current_funds: 250 }).eq('id', trilovationId);
    await supabase.from('users').update({ capital: 1000 }).in('id', [ticoon1Id, ticoon2Id]);

    const dates = ['2024-03-26', '2024-03-27', '2024-03-28'];
    const dailyCost = 100;
    
    for (const date of dates) {
      const { error } = await supabase.rpc('process_trilovation_cost', {
        p_trilovation_id: trilovationId,
        p_amount: dailyCost,
        p_date: date,
      });
      
      expect(error).toBeNull();
    }

    // After 3 days of 100 cost each, starting from 250:
    // Day 1: 250 - 100 = 150
    // Day 2: 150 - 100 = 50
    // Day 3: 50 - 100 = shortfall of 50 (distributed to TiCoons)
    
    const { data: trilovation } = await supabase
      .from('trilovations')
      .select('current_funds')
      .eq('id', trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(0);

    // Verify cost records
    const { data: costRecords } = await supabase
      .from('cost_records')
      .select()
      .eq('trilovation_id', trilovationId)
      .in('deduction_date', dates);

    expect(costRecords).toHaveLength(4); // 3 regular deductions + 1 shortfall record
  });

  it('should handle exact boundary condition', async () => {
    // Reset state for this test
    await supabase.from('cost_records').delete().eq('trilovation_id', trilovationId);
    await supabase.from('trilovations').update({ current_funds: 100 }).eq('id', trilovationId);
    await supabase.from('users').update({ capital: 1000 }).in('id', [ticoon1Id, ticoon2Id]);

    const testDate = '2024-03-29';
    
    const { error } = await supabase.rpc('process_trilovation_cost', {
      p_trilovation_id: trilovationId,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).toBeNull();

    const { data: trilovation } = await supabase
      .from('trilovations')
      .select('current_funds')
      .eq('id', trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(0);

    // Verify single cost record
    const { data: costRecords } = await supabase
      .from('cost_records')
      .select()
      .eq('trilovation_id', trilovationId)
      .eq('deduction_date', testDate);

    expect(costRecords).toHaveLength(1);
    expect(costRecords![0].amount).toBe(100);
  });

  it('should handle one TiCoon with 0% ownership', async () => {
    // Create a separate trilovation and ticoons for this test
    const { data: zeroOwnershipTrilovation, error: trilovationError } = await supabase
      .from('trilovations')
      .insert({
        name: 'Zero Ownership Test Trilovation',
        daily_cost: 100,
        current_funds: 50,
      })
      .select()
      .single();

    if (trilovationError) throw trilovationError;
    if (!zeroOwnershipTrilovation) throw new Error('Failed to create test trilovation');

    const { data: testTicoon3, error: ticoonError } = await supabase
      .from('users')
      .insert({
        email: 'test_ticoon3_zero_ownership@test.com',
        role: 'ticoon',
        capital: 1000,
        full_name: 'Test TiCoon 3'
      })
      .select()
      .single();

    if (ticoonError) {
      // Clean up the trilovation if ticoon creation fails
      await supabase.from('trilovations').delete().eq('id', zeroOwnershipTrilovation.id);
      throw ticoonError;
    }
    if (!testTicoon3) {
      await supabase.from('trilovations').delete().eq('id', zeroOwnershipTrilovation.id);
      throw new Error('Failed to create test ticoon');
    }

    try {
      // Set up ownership structure
      const { error: ownershipError } = await supabase
        .from('ticoon_trilovations')
        .insert([
          {
            ticoon_id: testTicoon3.id,
            trilovation_id: zeroOwnershipTrilovation.id,
            ownership_percentage: 100,
          },
          {
            ticoon_id: ticoon1Id,
            trilovation_id: zeroOwnershipTrilovation.id,
            ownership_percentage: 0,
          },
        ]);

      if (ownershipError) throw ownershipError;

      const testDate = '2024-03-29'; // Friday 
      
      // Verify initial state
      const { data: initialState } = await supabase
        .from('trilovations')
        .select('current_funds')
        .eq('id', zeroOwnershipTrilovation.id)
        .single();
      expect(initialState?.current_funds).toBe(50);

      const { error } = await supabase.rpc('process_trilovation_cost', {
        p_trilovation_id: zeroOwnershipTrilovation.id,
        p_amount: 100,
        p_date: testDate,
      });

      expect(error).toBeNull();

      // Verify cost records were created
      const { data: costRecords } = await supabase
        .from('cost_records')
        .select()
        .eq('trilovation_id', zeroOwnershipTrilovation.id)
        .eq('deduction_date', testDate);

      console.log('Cost records:', costRecords);

      // Verify final trilovation state
      const { data: finalState } = await supabase
        .from('trilovations')
        .select('current_funds')
        .eq('id', zeroOwnershipTrilovation.id)
        .single();

      console.log('Final trilovation funds:', finalState?.current_funds);

      // Check capitals
      const { data: ticoons } = await supabase
        .from('users')
        .select('id, capital')
        .in('id', [testTicoon3.id, ticoon1Id]);

      const ticoon3 = ticoons!.find(t => t.id === testTicoon3.id);
      const ticoon1 = ticoons!.find(t => t.id === ticoon1Id);

      console.log('TiCoon3 capital:', ticoon3?.capital);
      console.log('TiCoon1 capital:', ticoon1?.capital);

      // Shortfall was 50, all goes to TiCoon3
      expect(ticoon3?.capital).toBe(950); // 1000 - 50
      expect(ticoon1?.capital).toBe(1000); // Unchanged
    } finally {
      // Cleanup - ensure this runs even if test fails
      await supabase.from('cost_records').delete().eq('trilovation_id', zeroOwnershipTrilovation.id);
      await supabase.from('ticoon_trilovations').delete().eq('trilovation_id', zeroOwnershipTrilovation.id);
      await supabase.from('trilovations').delete().eq('id', zeroOwnershipTrilovation.id);
      await supabase.from('users').delete().eq('id', testTicoon3.id);
    }
  });

  it('should handle all TiCoons with 0% ownership', async () => {
    // Create a separate trilovation for this test
    const { data: allZeroTrilovation, error: trilovationError } = await supabase
      .from('trilovations')
      .insert({
        name: 'All Zero Ownership Test Trilovation',
        daily_cost: 100,
        current_funds: 50,
      })
      .select()
      .single();

    if (trilovationError) throw trilovationError;
    if (!allZeroTrilovation) throw new Error('Failed to create test trilovation');

    try {
      // Set up all zero ownership structure
      const { error: ownershipError } = await supabase
        .from('ticoon_trilovations')
        .insert([
          {
            ticoon_id: ticoon1Id,
            trilovation_id: allZeroTrilovation.id,
            ownership_percentage: 0,
          },
          {
            ticoon_id: ticoon2Id,
            trilovation_id: allZeroTrilovation.id,
            ownership_percentage: 0,
          },
        ]);

      if (ownershipError) throw ownershipError;

      // Verify initial ownership setup
      const { data: ownershipRecords } = await supabase
        .from('ticoon_trilovations')
        .select('ownership_percentage')
        .eq('trilovation_id', allZeroTrilovation.id);

      expect(ownershipRecords).toHaveLength(2);
      expect(ownershipRecords!.every(record => record.ownership_percentage === 0)).toBe(true);

      const testDate = '2024-03-29';
    
      const { error } = await supabase.rpc('process_trilovation_cost', {
        p_trilovation_id: allZeroTrilovation.id,
        p_amount: 100,
        p_date: testDate,
      });

      // Should succeed since we now handle 0% ownership as equal distribution
      expect(error).toBeNull();

      // Verify trilovation funds were reduced
      const { data: trilovation } = await supabase
        .from('trilovations')
        .select('current_funds')
        .eq('id', allZeroTrilovation.id)
        .single();

      expect(trilovation?.current_funds).toBe(0); // Used all 50 funds

      // Verify ticoon capitals were reduced equally
      const { data: ticoons } = await supabase
        .from('users')
        .select('id, capital')
        .in('id', [ticoon1Id, ticoon2Id]);

      const ticoon1 = ticoons!.find(t => t.id === ticoon1Id);
      const ticoon2 = ticoons!.find(t => t.id === ticoon2Id);

      // Shortfall was 50, split equally between two TiCoons
      expect(ticoon1?.capital).toBe(975); // 1000 - (50/2)
      expect(ticoon2?.capital).toBe(975); // 1000 - (50/2)

      // Verify cost records
      const { data: costRecords } = await supabase
        .from('cost_records')
        .select()
        .eq('trilovation_id', allZeroTrilovation.id)
        .eq('deduction_date', testDate);

      expect(costRecords).toHaveLength(2); // One for funds use, one for shortfall
      const fundsCost = costRecords!.find(r => r.amount === 50);
      const shortfallCost = costRecords!.find(r => r.amount === 50);
      expect(fundsCost).toBeDefined();
      expect(shortfallCost).toBeDefined();
    } finally {
      // Cleanup - ensure this runs even if test fails
      await supabase.from('cost_records').delete().eq('trilovation_id', allZeroTrilovation.id);
      await supabase.from('ticoon_trilovations').delete().eq('trilovation_id', allZeroTrilovation.id);
      await supabase.from('trilovations').delete().eq('id', allZeroTrilovation.id);
    }
  });

  it('should handle trilovation with zero initial funds', async () => {
    // Create a separate trilovation for this test
    const { data: zeroFundsTrilovation, error: trilovationError } = await supabase
      .from('trilovations')
      .insert({
        name: 'Zero Initial Funds Trilovation',
        daily_cost: 100,
        current_funds: 0,
      })
      .select()
      .single();

    if (trilovationError) throw trilovationError;
    if (!zeroFundsTrilovation) throw new Error('Failed to create test trilovation');

    try {
      // Reset TiCoons' capital to initial state
      await supabase
        .from('users')
        .update({ capital: 1000 })
        .in('id', [ticoon1Id, ticoon2Id]);

      // Set up ownership structure (60/40 split)
      const { error: ownershipError } = await supabase
        .from('ticoon_trilovations')
        .insert([
          {
            ticoon_id: ticoon1Id,
            trilovation_id: zeroFundsTrilovation.id,
            ownership_percentage: 60,
          },
          {
            ticoon_id: ticoon2Id,
            trilovation_id: zeroFundsTrilovation.id,
            ownership_percentage: 40,
          },
        ]);

      if (ownershipError) throw ownershipError;

      const testDate = '2024-03-29';
      const dailyCost = 100;

      // Process the daily cost
      const { error } = await supabase.rpc('process_trilovation_cost', {
        p_trilovation_id: zeroFundsTrilovation.id,
        p_amount: dailyCost,
        p_date: testDate,
      });

      expect(error).toBeNull();

      // Verify trilovation funds remained at zero
      const { data: trilovation } = await supabase
        .from('trilovations')
        .select('current_funds')
        .eq('id', zeroFundsTrilovation.id)
        .single();

      expect(trilovation?.current_funds).toBe(0);

      // Verify ticoon capitals were reduced according to ownership percentages
      const { data: ticoons } = await supabase
        .from('users')
        .select('id, capital')
        .in('id', [ticoon1Id, ticoon2Id]);

      const ticoon1 = ticoons!.find(t => t.id === ticoon1Id);
      const ticoon2 = ticoons!.find(t => t.id === ticoon2Id);

      // Full cost of 100 should be split 60/40
      expect(ticoon1?.capital).toBe(940); // 1000 - (100 * 0.6)
      expect(ticoon2?.capital).toBe(960); // 1000 - (100 * 0.4)

      // Verify cost record
      const { data: costRecords } = await supabase
        .from('cost_records')
        .select()
        .eq('trilovation_id', zeroFundsTrilovation.id)
        .eq('deduction_date', testDate);

      expect(costRecords).toHaveLength(1);
      expect(costRecords![0].amount).toBe(100);
    } finally {
      // Cleanup
      await supabase.from('cost_records').delete().eq('trilovation_id', zeroFundsTrilovation.id);
      await supabase.from('ticoon_trilovations').delete().eq('trilovation_id', zeroFundsTrilovation.id);
      await supabase.from('trilovations').delete().eq('id', zeroFundsTrilovation.id);
    }
  });

}); 