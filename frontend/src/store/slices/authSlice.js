import { createSlice } from '@reduxjs/toolkit';

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    profile: null,
    isAuthenticated: false,
  },
  reducers: {
    setCredentials(state, action) {
      state.user = action.payload.user;
      state.profile = action.payload.profile ?? state.profile;
      state.isAuthenticated = Boolean(action.payload.user);
    },
    clearCredentials(state) {
      state.user = null;
      state.profile = null;
      state.isAuthenticated = false;
    },
  },
});

export const { setCredentials, clearCredentials } = authSlice.actions;
export default authSlice.reducer;
