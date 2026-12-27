import { useSelector } from "react-redux";
import { apiSlice } from "../api/apiSlice";

// The signed-in user's company. Signing in resets the API cache, so it never carries over.
export const organizationApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getOrganization: builder.query({
      query: () => "/organization",
      transformResponse: (response) => response.data,
      providesTags: ["Organization"],
    }),
    uploadOrganizationLogo: builder.mutation({
      query: (file) => {
        const body = new FormData();
        body.append("logo", file);
        return { url: "/organization/logo", method: "PUT", body };
      },
      invalidatesTags: ["Organization"],
    }),
    removeOrganizationLogo: builder.mutation({
      query: () => ({ url: "/organization/logo", method: "DELETE" }),
      invalidatesTags: ["Organization"],
    }),
  }),
});

export const {
  useGetOrganizationQuery,
  useUploadOrganizationLogoMutation,
  useRemoveOrganizationLogoMutation,
} = organizationApi;

// Name and logo to show for the workspace. The name from sign-in covers the first load.
export const useWorkspace = () => {
  const companyName = useSelector((state) => state.auth.user?.companyName);
  const { data } = useGetOrganizationQuery();
  return { name: data?.name || companyName || "Workspace", logoUrl: data?.logoUrl || "" };
};
