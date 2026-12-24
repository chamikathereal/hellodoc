import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertQueueTransition,
  estimateWaitMinutes,
  isCallableSessionStatus,
} from '../../src/clinic-queue/queue-state.js';

describe('queue state machine', () => {
  it('allows documented transitions and recall', () => {
    assert.doesNotThrow(() => assertQueueTransition('RESERVED', 'WAITING'));
    assert.doesNotThrow(() => assertQueueTransition('WAITING', 'CALLED'));
    assert.doesNotThrow(() => assertQueueTransition('CALLED', 'CALLED'));
    assert.doesNotThrow(() => assertQueueTransition('CALLED', 'IN_SERVICE'));
    assert.doesNotThrow(() => assertQueueTransition('IN_SERVICE', 'COMPLETED'));
    assert.throws(() => assertQueueTransition('COMPLETED', 'WAITING'));
    assert.throws(() => assertQueueTransition('IN_SERVICE', 'SKIPPED'));
  });

  it('only OPEN sessions are callable', () => {
    assert.equal(isCallableSessionStatus('OPEN'), true);
    assert.equal(isCallableSessionStatus('PAUSED'), false);
    assert.equal(isCallableSessionStatus('SCHEDULED'), false);
  });

  it('returns unavailable estimates when paused', () => {
    const estimate = estimateWaitMinutes({
      sessionStatus: 'PAUSED',
      peopleAhead: 3,
      avgMinutes: 10,
      hasActiveTurn: true,
    });
    assert.equal(estimate.available, false);
  });

  it('returns waiting-for-doctor when doctor has not arrived', () => {
    const estimate = estimateWaitMinutes({
      sessionStatus: 'SCHEDULED',
      doctorArrived: false,
      peopleAhead: 3,
      avgMinutes: 10,
      hasActiveTurn: false,
    });
    assert.equal(estimate.available, false);
    assert.equal(estimate.reason, 'doctor_not_arrived');
    assert.equal(estimate.timeLabel, null);
  });

  it('returns a bounded wait range and clock time anchored to doctor arrival', () => {
    const arrivedAt = new Date('2026-12-21T10:50:00.000Z'); // 4:20 PM Asia/Colombo
    const now = new Date('2026-12-21T10:50:00.000Z');
    const estimate = estimateWaitMinutes({
      sessionStatus: 'OPEN',
      doctorArrived: true,
      doctorArrivedAt: arrivedAt,
      now,
      timezone: 'Asia/Colombo',
      peopleAhead: 2,
      avgMinutes: 10,
      hasActiveTurn: false,
    });
    assert.equal(estimate.available, true);
    assert.equal(estimate.minutesLow, 16);
    assert.equal(estimate.minutesHigh, 25);
    assert.equal(estimate.estimatedAtLow, '2026-12-21T11:06:00.000Z');
    assert.equal(estimate.estimatedAtHigh, '2026-12-21T11:15:00.000Z');
    assert.ok(estimate.timeLabel?.includes('4:36'));
    assert.ok(estimate.timeLabel?.includes('4:45'));
  });
});
