import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import stickyNoteService from "./stickyNoteService";

const createInitialState = () => ({
  stickyNotes: [],
  isError: false,
  isSuccess: false,
  isLoading: false,
  hasLoaded: false, // first fetch settled (skeleton until then, cached notes afterwards)
  isCreating: false,
  message: "",
  fetchRequestId: null,
  createRequestId: null,
  pendingUpdates: {}, // noteId -> requestId of its newest save (older responses are ignored)
});

const initialState = createInitialState();

// Login / logout / impersonation switch users without a page reload — drop the old user's notes
const SESSION_CHANGE_ACTIONS = new Set([
  "auth/loginUser/fulfilled",
  "auth/logoutUser/fulfilled",
  "auth/logoutUser/rejected",
  "auth/impersonateUser/fulfilled",
  "auth/exitImpersonation",
]);

const errorMessage = (error) =>
  (error.response && error.response.data && error.response.data.message) ||
  error.message ||
  error.toString();

// Get user sticky notes
export const getStickyNotes = createAsyncThunk(
  "stickyNotes/getAll",
  async (_, thunkAPI) => {
    try {
      return await stickyNoteService.getStickyNotes();
    } catch (error) {
      return thunkAPI.rejectWithValue(errorMessage(error));
    }
  },
  {
    // One list request at a time (StrictMode double-mount, quick revisits)
    condition: (_, { getState }) => !getState().stickyNotes.fetchRequestId,
  }
);

// Create new sticky note
export const createStickyNote = createAsyncThunk(
  "stickyNotes/create",
  async (stickyNoteData, thunkAPI) => {
    try {
      return await stickyNoteService.createStickyNote(stickyNoteData);
    } catch (error) {
      return thunkAPI.rejectWithValue(errorMessage(error));
    }
  },
  {
    // Double-clicking "New Note" must not create two notes
    condition: (_, { getState }) => !getState().stickyNotes.isCreating,
  }
);

// Update sticky note (only the changed fields are sent)
export const updateStickyNote = createAsyncThunk(
  "stickyNotes/update",
  async ({ id, stickyNoteData }, thunkAPI) => {
    try {
      return await stickyNoteService.updateStickyNote(id, stickyNoteData);
    } catch (error) {
      return thunkAPI.rejectWithValue(errorMessage(error));
    }
  },
  {
    // A note that was just deleted (or a logged-out session) has nothing left to save
    condition: ({ id } = {}, { getState }) =>
      !!id && getState().stickyNotes.stickyNotes.some((note) => note._id === id),
  }
);

// Delete sticky note
export const deleteStickyNote = createAsyncThunk(
  "stickyNotes/delete",
  async (id, thunkAPI) => {
    try {
      return await stickyNoteService.deleteStickyNote(id);
    } catch (error) {
      return thunkAPI.rejectWithValue(errorMessage(error));
    }
  }
);

export const stickyNoteSlice = createSlice({
  name: "stickyNotes",
  initialState,
  reducers: {
    reset: () => createInitialState(),
    clearStickyNoteError: (state) => {
      state.isError = false;
      state.message = "";
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(getStickyNotes.pending, (state, action) => {
        state.isLoading = true;
        state.fetchRequestId = action.meta.requestId;
      })
      .addCase(getStickyNotes.fulfilled, (state, action) => {
        // Response from a previous session — ignore
        if (state.fetchRequestId !== action.meta.requestId) return;
        state.fetchRequestId = null;
        state.isLoading = false;
        state.isSuccess = true;
        state.hasLoaded = true;
        const current = new Map(state.stickyNotes.map((note) => [note._id, note]));
        // Keep local edits that are still being saved
        state.stickyNotes = (Array.isArray(action.payload) ? action.payload : []).map((note) => {
          const local = current.get(note._id);
          return local && state.pendingUpdates[note._id]
            ? { ...note, content: local.content, color: local.color }
            : note;
        });
      })
      .addCase(getStickyNotes.rejected, (state, action) => {
        if (state.fetchRequestId !== action.meta.requestId) return;
        state.fetchRequestId = null;
        state.isLoading = false;
        state.hasLoaded = true;
        state.isError = true;
        state.message = action.payload;
      })
      .addCase(createStickyNote.pending, (state, action) => {
        state.isCreating = true;
        state.createRequestId = action.meta.requestId;
      })
      .addCase(createStickyNote.fulfilled, (state, action) => {
        if (state.createRequestId !== action.meta.requestId) return;
        state.createRequestId = null;
        state.isCreating = false;
        state.isSuccess = true;
        if (!state.stickyNotes.some((note) => note._id === action.payload._id)) {
          state.stickyNotes.unshift(action.payload);
        }
      })
      .addCase(createStickyNote.rejected, (state, action) => {
        if (state.createRequestId !== action.meta.requestId) return;
        state.createRequestId = null;
        state.isCreating = false;
      })
      .addCase(updateStickyNote.pending, (state, action) => {
        const { id, stickyNoteData = {} } = action.meta.arg;
        state.pendingUpdates[id] = action.meta.requestId;
        // Optimistic: the store reflects the edit immediately
        const note = state.stickyNotes.find((n) => n._id === id);
        if (note) {
          if (stickyNoteData.content !== undefined) note.content = stickyNoteData.content;
          if (stickyNoteData.color !== undefined) note.color = stickyNoteData.color;
        }
      })
      .addCase(updateStickyNote.fulfilled, (state, action) => {
        const { id } = action.meta.arg;
        // A newer save for this note is in flight — this response is already stale
        if (state.pendingUpdates[id] !== action.meta.requestId) return;
        delete state.pendingUpdates[id];
        const idx = state.stickyNotes.findIndex((n) => n._id === id);
        if (idx !== -1) state.stickyNotes[idx] = action.payload;
      })
      .addCase(updateStickyNote.rejected, (state, action) => {
        if (action.meta.condition) return;
        const { id } = action.meta.arg;
        if (state.pendingUpdates[id] === action.meta.requestId) delete state.pendingUpdates[id];
      })
      .addCase(deleteStickyNote.fulfilled, (state, action) => {
        const id = action.payload?.id || action.meta.arg;
        state.stickyNotes = state.stickyNotes.filter((note) => note._id !== id);
        delete state.pendingUpdates[id];
      })
      .addMatcher(
        (action) => SESSION_CHANGE_ACTIONS.has(action.type),
        () => createInitialState()
      );
  },
});

export const { reset, clearStickyNoteError } = stickyNoteSlice.actions;
export default stickyNoteSlice.reducer;
