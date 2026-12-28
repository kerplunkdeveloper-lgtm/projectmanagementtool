import toast from "react-hot-toast";
import { apiSlice } from "../api/apiSlice";

// Saves for the same day are sent one after another, so a quick tick then untick cannot arrive swapped
const queues = new Map();
const inOrder = (key, task) => {
  const next = (queues.get(key) || Promise.resolve()).then(task, task);
  queues.set(key, next);
  return next;
};

const message = (error) => error?.data?.message || "Could not save. Check your connection and try again.";

// Signing in or switching user resets the API cache, so one person's habits never show to another
const habitApi = apiSlice.enhanceEndpoints({ addTagTypes: ["Habit"] }).injectEndpoints({
  endpoints: (builder) => ({
    getHabitBoard: builder.query({
      query: () => "/habits",
      transformResponse: (response) => response.data,
      providesTags: ["Habit"],
    }),
    createHabits: builder.mutation({
      query: (body) => ({ url: "/habits", method: "POST", body }),
      invalidatesTags: ["Habit"],
    }),
    updateHabit: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/habits/${id}`, method: "PUT", body }),
      invalidatesTags: ["Habit"],
    }),
    deleteHabit: builder.mutation({
      query: (id) => ({ url: `/habits/${id}`, method: "DELETE" }),
      invalidatesTags: ["Habit"],
    }),
    reorderHabits: builder.mutation({
      query: (ids) => ({ url: "/habits/order", method: "PUT", body: { ids } }),
      async onQueryStarted(ids, { dispatch, queryFulfilled }) {
        dispatch(
          habitApi.util.updateQueryData("getHabitBoard", undefined, (draft) => {
            draft.habits.sort((a, b) => ids.indexOf(a._id) - ids.indexOf(b._id));
          }),
        );
        try {
          await queryFulfilled;
        } catch ({ error }) {
          toast.error(message(error));
          dispatch(habitApi.util.invalidateTags(["Habit"]));
        }
      },
    }),
    // { date, habitId, done } and or { date, mood, motivation }. Shown at once, saved behind.
    updateHabitDay: builder.mutation({
      queryFn: ({ date, ...body }, _api, _extra, baseQuery) =>
        inOrder(date, () => baseQuery({ url: `/habits/days/${date}`, method: "PUT", body })),
      async onQueryStarted({ date, habitId, done, mood, motivation }, { dispatch, queryFulfilled }) {
        dispatch(
          habitApi.util.updateQueryData("getHabitBoard", undefined, (draft) => {
            let day = draft.days.find((d) => d.date === date);
            if (!day) {
              draft.days.push({ date, done: [], mood: null, motivation: null });
              day = draft.days[draft.days.length - 1];
            }
            if (habitId) {
              day.done = day.done.filter((id) => id !== habitId);
              if (done) day.done.push(habitId);
            }
            if (mood !== undefined) day.mood = mood;
            if (motivation !== undefined) day.motivation = motivation;
          }),
        );
        try {
          await queryFulfilled;
        } catch ({ error }) {
          toast.error(message(error), { id: "habit-save" });
          dispatch(habitApi.util.invalidateTags(["Habit"]));
        }
      },
    }),
  }),
});

export const habitError = message;

export const {
  useGetHabitBoardQuery,
  useCreateHabitsMutation,
  useUpdateHabitMutation,
  useDeleteHabitMutation,
  useReorderHabitsMutation,
  useUpdateHabitDayMutation,
} = habitApi;
