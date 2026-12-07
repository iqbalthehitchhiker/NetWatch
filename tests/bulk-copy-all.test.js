/** @vitest-environment jsdom */
/**
 * tests/bulk-copy-all.test.js
 * Tests for the "Copy all" button in bulk student creation results.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Bulk creation "Copy all" button', () => {
  let app, api, auth;
  let mockClipboard;
  let originalClipboard;

  beforeEach(async () => {
    // Reset modules
    vi.resetModules();

    // Load real index.html and inject into DOM
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf-8');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.innerHTML = parsed.body.innerHTML;

    // Mock window functions
    window.alert = vi.fn();
    window.scrollTo = vi.fn();

    // Mock clipboard
    mockClipboard = {
      writeText: vi.fn().mockResolvedValue(undefined),
    };
    originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      value: mockClipboard,
      writable: true,
      configurable: true,
    });

    // Import modules
    auth = await import('../src/auth.js');
    api = await import('../src/api.js');
    app = await import('../src/app.js');

    // Set instructor token
    auth.setInstructorToken('test-token', 'Test Instructor');

    // Mock api.bulkCreateStudents
    vi.spyOn(api, 'bulkCreateStudents');

    // Mock api.getAllStudents for refreshStudentList
    vi.spyOn(api, 'getAllStudents').mockResolvedValue({
      ok: true,
      students: [],
    });

    // Trigger DOMContentLoaded
    document.dispatchEvent(new Event('DOMContentLoaded'));
  });

  afterEach(() => {
    // Restore clipboard
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        writable: true,
        configurable: true,
      });
    } else {
      delete navigator.clipboard;
    }

    vi.restoreAllMocks();
  });

  it('copies all created students in tab-separated format, excluding duplicates and invalids', async () => {
    // Mock bulkCreateStudents to return mixed results
    const mockResults = [
      { status: 'created', npm: '1111111111', name: 'Alice Test', password: 'pass1234' },
      { status: 'created', npm: '2222222222', name: 'Bob Test', password: 'pass5678' },
      { status: 'duplicate', npm: '3333333333', name: 'Charlie Existing' },
      { status: 'invalid', npm: 'bad', error: 'Invalid NPM format' },
    ];

    api.bulkCreateStudents.mockResolvedValue({
      ok: true,
      results: mockResults,
    });

    // Fill the textarea
    const textarea = document.getElementById('bulk-student-input');
    textarea.value = 'Alice Test-1111111111\nBob Test-2222222222\nCharlie Existing-3333333333\nInvalid-bad';

    // Submit
    await app.submitBulkStudents();

    // Wait for results container to become visible
    await vi.waitFor(() => {
      const container = document.getElementById('bulk-results');
      return container && container.style.display !== 'none';
    });

    // Click the "Copy all" button
    const copyAllBtn = document.getElementById('bulk-copy-all');
    expect(copyAllBtn).toBeTruthy();
    copyAllBtn.click();

    // Wait for clipboard call
    await vi.waitFor(() => {
      expect(mockClipboard.writeText).toHaveBeenCalled();
    });

    // Verify the text format
    const expectedText = 'NPM\tName\tPassword\n1111111111\tAlice Test\tpass1234\n2222222222\tBob Test\tpass5678';
    expect(mockClipboard.writeText).toHaveBeenCalledWith(expectedText);

    // Verify button feedback
    await vi.waitFor(() => {
      expect(copyAllBtn.textContent).toBe('✓ Copied');
    });
  });

  it('does not show "Copy all" button when all entries are duplicates or invalid', async () => {
    // Mock bulkCreateStudents with no created students
    const mockResults = [
      { status: 'duplicate', npm: '3333333333', name: 'Charlie Existing' },
      { status: 'invalid', npm: 'bad', error: 'Invalid NPM format' },
    ];

    api.bulkCreateStudents.mockResolvedValue({
      ok: true,
      results: mockResults,
    });

    // Fill the textarea
    const textarea = document.getElementById('bulk-student-input');
    textarea.value = 'Charlie Existing-3333333333\nInvalid Name-bad';

    // Submit
    await app.submitBulkStudents();

    // Wait for results to be displayed
    await vi.waitFor(() => {
      const container = document.getElementById('bulk-results');
      return container.style.display !== 'none';
    });

    // Verify "Copy all" button does not exist
    const copyAllBtn = document.getElementById('bulk-copy-all');
    expect(copyAllBtn).toBeFalsy();
  });

  it('handles single created student correctly', async () => {
    // Mock bulkCreateStudents with one created student
    const mockResults = [
      { status: 'created', npm: '9999999999', name: 'Single Student', password: 'solo1234' },
    ];

    api.bulkCreateStudents.mockResolvedValue({
      ok: true,
      results: mockResults,
    });

    // Fill the textarea
    const textarea = document.getElementById('bulk-student-input');
    textarea.value = 'Single Student-9999999999';

    // Submit
    await app.submitBulkStudents();

    // Wait for results
    await vi.waitFor(() => {
      const btn = document.getElementById('bulk-copy-all');
      return btn !== null;
    });

    // Click the button
    const copyAllBtn = document.getElementById('bulk-copy-all');
    copyAllBtn.click();

    // Verify the text
    await vi.waitFor(() => {
      expect(mockClipboard.writeText).toHaveBeenCalled();
    });

    const expectedText = 'NPM\tName\tPassword\n9999999999\tSingle Student\tsolo1234';
    expect(mockClipboard.writeText).toHaveBeenCalledWith(expectedText);
  });
});
