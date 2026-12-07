/** @vitest-environment jsdom */
/**
 * tests/copy-to-clipboard.test.js
 * Tests for the copyToClipboard function with button feedback.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('copyToClipboard', () => {
  let app;
  let mockClipboard;
  let mockExecCommand;
  let originalClipboard;
  let originalExecCommand;

  beforeEach(async () => {
    // Fresh import
    vi.resetModules();
    app = await import('../src/app.js');

    // Save originals
    originalClipboard = navigator.clipboard;
    originalExecCommand = document.execCommand;
  });

  afterEach(() => {
    // Restore originals
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        writable: true,
        configurable: true,
      });
    } else {
      delete navigator.clipboard;
    }
    
    if (originalExecCommand) {
      document.execCommand = originalExecCommand;
    }
    
    vi.restoreAllMocks();
  });

  it('navigator.clipboard.writeText resolves: called with text, button shows ✓ Copied, no alert', async () => {
    // Mock navigator.clipboard
    mockClipboard = {
      writeText: vi.fn().mockResolvedValue(undefined),
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: mockClipboard,
      writable: true,
      configurable: true,
    });

    // Mock alert to ensure it's not called
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    // Create a button
    const btn = document.createElement('button');
    btn.textContent = 'Copy';
    document.body.appendChild(btn);

    // Call copyToClipboard
    app.copyToClipboard('test-password-123', btn);

    // Wait for the promise to resolve
    await vi.waitFor(() => {
      expect(mockClipboard.writeText).toHaveBeenCalledWith('test-password-123');
    });

    // Check button text changed
    await vi.waitFor(() => {
      expect(btn.textContent).toBe('✓ Copied');
    });

    // Verify alert was not called
    expect(alertSpy).not.toHaveBeenCalled();

    // Clean up
    document.body.removeChild(btn);
  });

  it('navigator.clipboard.writeText rejects: button shows Copy failed', async () => {
    // Mock navigator.clipboard to reject
    mockClipboard = {
      writeText: vi.fn().mockRejectedValue(new Error('Clipboard error')),
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: mockClipboard,
      writable: true,
      configurable: true,
    });

    // Mock alert to ensure it's not called
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    // Create a button
    const btn = document.createElement('button');
    btn.textContent = 'Copy';
    document.body.appendChild(btn);

    // Call copyToClipboard
    app.copyToClipboard('test-password-456', btn);

    // Wait for the promise to reject and button to update
    await vi.waitFor(() => {
      expect(btn.textContent).toBe('Copy failed');
    });

    // Verify alert was not called
    expect(alertSpy).not.toHaveBeenCalled();

    // Clean up
    document.body.removeChild(btn);
  });

  it('navigator.clipboard undefined and execCommand returns true: shows ✓ Copied', () => {
    // Remove navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      writable: true,
      configurable: true,
    });

    // Mock execCommand to return true
    mockExecCommand = vi.fn().mockReturnValue(true);
    document.execCommand = mockExecCommand;

    // Mock alert to ensure it's not called
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    // Create a button
    const btn = document.createElement('button');
    btn.textContent = 'Copy';
    document.body.appendChild(btn);

    // Call copyToClipboard
    app.copyToClipboard('fallback-password', btn);

    // Check execCommand was called with 'copy'
    expect(mockExecCommand).toHaveBeenCalledWith('copy');

    // Check button text
    expect(btn.textContent).toBe('✓ Copied');

    // Verify alert was not called
    expect(alertSpy).not.toHaveBeenCalled();

    // Clean up
    document.body.removeChild(btn);
  });

  it('navigator.clipboard undefined and execCommand returns false: shows Copy failed', () => {
    // Remove navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      writable: true,
      configurable: true,
    });

    // Mock execCommand to return false
    mockExecCommand = vi.fn().mockReturnValue(false);
    document.execCommand = mockExecCommand;

    // Mock alert to ensure it's not called
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    // Create a button
    const btn = document.createElement('button');
    btn.textContent = 'Copy';
    document.body.appendChild(btn);

    // Call copyToClipboard
    app.copyToClipboard('fallback-password-2', btn);

    // Check execCommand was called with 'copy'
    expect(mockExecCommand).toHaveBeenCalledWith('copy');

    // Check button text
    expect(btn.textContent).toBe('Copy failed');

    // Verify alert was not called
    expect(alertSpy).not.toHaveBeenCalled();

    // Clean up
    document.body.removeChild(btn);
  });

  it('works without button parameter (backward compatibility)', async () => {
    // Mock navigator.clipboard
    mockClipboard = {
      writeText: vi.fn().mockResolvedValue(undefined),
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: mockClipboard,
      writable: true,
      configurable: true,
    });

    // Call without button - should not throw
    app.copyToClipboard('no-button-test');

    // Wait for the promise to resolve
    await vi.waitFor(() => {
      expect(mockClipboard.writeText).toHaveBeenCalledWith('no-button-test');
    });

    // Should complete without error
    expect(mockClipboard.writeText).toHaveBeenCalledTimes(1);
  });
});
