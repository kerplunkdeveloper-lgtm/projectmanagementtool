// features/clients/clientSlice.js

import {
  createSlice,
  createAsyncThunk,
} from "@reduxjs/toolkit";

import toast from "react-hot-toast";

import {
  getClientsAPI,
  createClientAPI,
  updateClientAPI,
  deleteClientAPI,
} from "./clientApi";
import { shareInFlight } from "../../utils/shareInFlight";

// Concurrent getClients() dispatches share one request
const fetchClientsShared = shareInFlight(getClientsAPI);



// ============================================
// GET CLIENTS
// ============================================

export const getClients =
  createAsyncThunk(
    "clients/getClients",
    async (_, thunkAPI) => {
      try {
        return await fetchClientsShared();
      } catch (error) {
        return thunkAPI.rejectWithValue(
          error.response.data.message
        );
      }
    }
  );



// ============================================
// CREATE CLIENT
// ============================================

export const createClient =
  createAsyncThunk(
    "clients/createClient",
    async (data, thunkAPI) => {
      try {
        return await createClientAPI(
          data
        );
      } catch (error) {
        return thunkAPI.rejectWithValue(
          error.response.data.message
        );
      }
    }
  );



// ============================================
// UPDATE CLIENT
// ============================================

export const updateClient =
  createAsyncThunk(
    "clients/updateClient",
    async (
      { id, data },
      thunkAPI
    ) => {
      try {
        return await updateClientAPI(
          id,
          data
        );
      } catch (error) {
        return thunkAPI.rejectWithValue(
          error.response.data.message
        );
      }
    }
  );



// ============================================
// DELETE CLIENT
// ============================================

export const deleteClient =
  createAsyncThunk(
    "clients/deleteClient",
    async (id, thunkAPI) => {
      try {
        return await deleteClientAPI(
          id
        );
      } catch (error) {
        return thunkAPI.rejectWithValue(
          error.response.data.message
        );
      }
    }
  );



const clientSlice = createSlice({
  name: "clients",

  initialState: {
    clients: [],
    loading: false,
    error: null,
  },

  reducers: {
    // Replace a client in the list (used after Client Split drag & drop reassign)
    clientReassigned: (state, action) => {
      state.clients = state.clients.map((c) => (c._id === action.payload._id ? action.payload : c));
    },
  },

  extraReducers: (builder) => {
    builder
      // RESET ON LOGOUT / LOGIN
      .addCase("auth/logoutUser/fulfilled", (state) => {
        state.clients = [];
        state.loading = false;
        state.error = null;
      })
      .addCase("auth/loginUser/fulfilled", (state) => {
        state.clients = [];
        state.loading = false;
        state.error = null;
      })

      // GET CLIENTS
      .addCase(
        getClients.pending,
        (state) => {
          state.loading = true;
        }
      )

      .addCase(
        getClients.fulfilled,
        (state, action) => {
          state.loading = false;
          state.clients =
            action.payload.data;
        }
      )

      .addCase(
        getClients.rejected,
        (state, action) => {
          state.loading = false;
          state.error =
            action.payload;

          toast.error(action.payload);
        }
      )



      // CREATE CLIENT
      .addCase(
        createClient.fulfilled,
        (state, action) => {
          state.clients.unshift(
            action.payload.data
          );

          toast.success(
            "Client Created"
          );
        }
      )



      // UPDATE CLIENT
      .addCase(
        updateClient.fulfilled,
        (state, action) => {
          state.clients =
            state.clients.map(
              (client) =>
                client._id ===
                action.payload.data._id
                  ? action.payload.data
                  : client
            );

          toast.success(
            "Client Updated"
          );
        }
      )



      // DELETE CLIENT
      .addCase(
        deleteClient.fulfilled,
        (state, action) => {
          state.clients =
            state.clients.filter(
              (client) =>
                client._id !==
                action.meta.arg
            );

          toast.success(
            "Client Deleted"
          );
        }
      );
  },
});

export const { clientReassigned } = clientSlice.actions;

export default clientSlice.reducer;