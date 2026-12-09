import { baseApi as api } from "./base";
export const addTagTypes = [
  "admin",
  "auth",
  "system",
  "planner",
  "public",
  "registry",
] as const;
const injectedRtkApi = api
  .enhanceEndpoints({
    addTagTypes,
  })
  .injectEndpoints({
    endpoints: (build) => ({
      auditRetrieve: build.query<AuditRetrieveApiResponse, AuditRetrieveApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/audit/`,
            params: {
              action: queryArg.action,
              limit: queryArg.limit,
              offset: queryArg.offset,
              pdn: queryArg.pdn,
              q: queryArg.q,
            },
          }),
          providesTags: ["admin"],
        },
      ),
      authCsrfRetrieve: build.query<
        AuthCsrfRetrieveApiResponse,
        AuthCsrfRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/auth/csrf/` }),
        providesTags: ["auth"],
      }),
      authLoginCreate: build.mutation<
        AuthLoginCreateApiResponse,
        AuthLoginCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/auth/login/`,
          method: "POST",
          body: queryArg.login,
        }),
        invalidatesTags: ["auth"],
      }),
      authLogoutCreate: build.mutation<
        AuthLogoutCreateApiResponse,
        AuthLogoutCreateApiArg
      >({
        query: () => ({ url: `/api/v1/auth/logout/`, method: "POST" }),
        invalidatesTags: ["auth"],
      }),
      authMeRetrieve: build.query<
        AuthMeRetrieveApiResponse,
        AuthMeRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/auth/me/` }),
        providesTags: ["auth"],
      }),
      healthRetrieve: build.query<
        HealthRetrieveApiResponse,
        HealthRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/health/` }),
        providesTags: ["system"],
      }),
      plannerCatalogSections: build.query<
        PlannerCatalogSectionsApiResponse,
        PlannerCatalogSectionsApiArg
      >({
        query: () => ({ url: `/api/v1/planner/catalog/` }),
        providesTags: ["planner"],
      }),
      plannerCatalogList: build.query<
        PlannerCatalogListApiResponse,
        PlannerCatalogListApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/catalog/${queryArg.kind}/`,
          params: {
            q: queryArg.q,
          },
        }),
        providesTags: ["planner"],
      }),
      plannerCatalogCreate: build.mutation<
        PlannerCatalogCreateApiResponse,
        PlannerCatalogCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/catalog/${queryArg.kind}/`,
          method: "POST",
          body: queryArg.catalogSave,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerCatalogItem: build.query<
        PlannerCatalogItemApiResponse,
        PlannerCatalogItemApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/catalog/${queryArg.kind}/${queryArg.id}/`,
        }),
        providesTags: ["planner"],
      }),
      plannerCatalogUpdate: build.mutation<
        PlannerCatalogUpdateApiResponse,
        PlannerCatalogUpdateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/catalog/${queryArg.kind}/${queryArg.id}/`,
          method: "PUT",
          body: queryArg.catalogSave,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerCatalogDestroy: build.mutation<
        PlannerCatalogDestroyApiResponse,
        PlannerCatalogDestroyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/catalog/${queryArg.kind}/${queryArg.id}/`,
          method: "DELETE",
        }),
        invalidatesTags: ["planner"],
      }),
      plannerCatalogNewRetrieve: build.query<
        PlannerCatalogNewRetrieveApiResponse,
        PlannerCatalogNewRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/catalog/${queryArg.kind}/new/`,
        }),
        providesTags: ["planner"],
      }),
      getApiV1PlannerCertsTemplateByFmt: build.query<
        GetApiV1PlannerCertsTemplateByFmtApiResponse,
        GetApiV1PlannerCertsTemplateByFmtApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/certs/template.${queryArg.fmt}`,
        }),
        providesTags: ["planner"],
      }),
      plannerDistributeCreate: build.mutation<
        PlannerDistributeCreateApiResponse,
        PlannerDistributeCreateApiArg
      >({
        query: () => ({ url: `/api/v1/planner/distribute/`, method: "POST" }),
        invalidatesTags: ["planner"],
      }),
      plannerGridRetrieve: build.query<
        PlannerGridRetrieveApiResponse,
        PlannerGridRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/grid/`,
          params: {
            date: queryArg.date,
          },
        }),
        providesTags: ["planner"],
      }),
      plannerLessonsDestroy: build.mutation<
        PlannerLessonsDestroyApiResponse,
        PlannerLessonsDestroyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/lessons/${queryArg.id}/`,
          method: "DELETE",
        }),
        invalidatesTags: ["planner"],
      }),
      plannerLessonsPlaceCreate: build.mutation<
        PlannerLessonsPlaceCreateApiResponse,
        PlannerLessonsPlaceCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/lessons/${queryArg.id}/place/`,
          method: "POST",
          body: queryArg.place,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerLessonsTeacherCreate: build.mutation<
        PlannerLessonsTeacherCreateApiResponse,
        PlannerLessonsTeacherCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/lessons/${queryArg.id}/teacher/`,
          method: "POST",
          body: queryArg.teacherChange,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerLessonsToggleRepeatCreate: build.mutation<
        PlannerLessonsToggleRepeatCreateApiResponse,
        PlannerLessonsToggleRepeatCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/lessons/${queryArg.id}/toggle-repeat/`,
          method: "POST",
        }),
        invalidatesTags: ["planner"],
      }),
      plannerLessonsUnplaceCreate: build.mutation<
        PlannerLessonsUnplaceCreateApiResponse,
        PlannerLessonsUnplaceCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/lessons/${queryArg.id}/unplace/`,
          method: "POST",
        }),
        invalidatesTags: ["planner"],
      }),
      plannerOverviewRetrieve: build.query<
        PlannerOverviewRetrieveApiResponse,
        PlannerOverviewRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/planner/overview/` }),
        providesTags: ["planner"],
      }),
      plannerReportsRetrieve: build.query<
        PlannerReportsRetrieveApiResponse,
        PlannerReportsRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/reports/${queryArg.kind}/`,
          params: {
            date: queryArg.date,
            from: queryArg["from"],
            school: queryArg.school,
            teacher: queryArg.teacher,
            to: queryArg.to,
          },
        }),
        providesTags: ["planner"],
      }),
      plannerReportsXlsxRetrieve: build.query<
        PlannerReportsXlsxRetrieveApiResponse,
        PlannerReportsXlsxRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/reports/${queryArg.kind}/xlsx/`,
          params: {
            date: queryArg.date,
            from: queryArg["from"],
            school: queryArg.school,
            teacher: queryArg.teacher,
            to: queryArg.to,
          },
        }),
        providesTags: ["planner"],
      }),
      plannerRequestFormRetrieve: build.query<
        PlannerRequestFormRetrieveApiResponse,
        PlannerRequestFormRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/planner/request-form/` }),
        providesTags: ["planner"],
      }),
      plannerRequestsList: build.query<
        PlannerRequestsListApiResponse,
        PlannerRequestsListApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/`,
          params: {
            q: queryArg.q,
            status: queryArg.status,
          },
        }),
        providesTags: ["planner"],
      }),
      plannerRequestsCreate: build.mutation<
        PlannerRequestsCreateApiResponse,
        PlannerRequestsCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/`,
          method: "POST",
          body: queryArg.requestCreate,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerRequestRetrieve: build.query<
        PlannerRequestRetrieveApiResponse,
        PlannerRequestRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/${queryArg.id}/`,
        }),
        providesTags: ["planner"],
      }),
      plannerRequestsPartialUpdate: build.mutation<
        PlannerRequestsPartialUpdateApiResponse,
        PlannerRequestsPartialUpdateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/${queryArg.id}/`,
          method: "PATCH",
          body: queryArg.patchedRequestUpdate,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerRequestsAcceptCreate: build.mutation<
        PlannerRequestsAcceptCreateApiResponse,
        PlannerRequestsAcceptCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/${queryArg.id}/accept/`,
          method: "POST",
          body: queryArg.accept,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerRequestsDistributeCreate: build.mutation<
        PlannerRequestsDistributeCreateApiResponse,
        PlannerRequestsDistributeCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/${queryArg.id}/distribute/`,
          method: "POST",
        }),
        invalidatesTags: ["planner"],
      }),
      plannerRequestsLessonsCreate: build.mutation<
        PlannerRequestsLessonsCreateApiResponse,
        PlannerRequestsLessonsCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/${queryArg.id}/lessons/`,
          method: "POST",
          body: queryArg.addLesson,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerRequestsRejectCreate: build.mutation<
        PlannerRequestsRejectCreateApiResponse,
        PlannerRequestsRejectCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/requests/${queryArg.id}/reject/`,
          method: "POST",
        }),
        invalidatesTags: ["planner"],
      }),
      plannerSettingsRetrieve: build.query<
        PlannerSettingsRetrieveApiResponse,
        PlannerSettingsRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/planner/settings/` }),
        providesTags: ["planner"],
      }),
      plannerSettingsUpdate: build.mutation<
        PlannerSettingsUpdateApiResponse,
        PlannerSettingsUpdateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/settings/`,
          method: "PUT",
          body: queryArg.settingsUpdate,
        }),
        invalidatesTags: ["planner"],
      }),
      plannerWindowsCreate: build.mutation<
        PlannerWindowsCreateApiResponse,
        PlannerWindowsCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/planner/windows/`,
          method: "POST",
          body: queryArg.window,
        }),
        invalidatesTags: ["planner"],
      }),
      publicRequestFormRetrieve: build.query<
        PublicRequestFormRetrieveApiResponse,
        PublicRequestFormRetrieveApiArg
      >({
        query: () => ({ url: `/api/v1/public/request-form/` }),
        providesTags: ["public"],
      }),
      publicRequestsCreate: build.mutation<
        PublicRequestsCreateApiResponse,
        PublicRequestsCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/public/requests/`,
          method: "POST",
          body: queryArg.requestCreate,
        }),
        invalidatesTags: ["public"],
      }),
      publicRequestsRetrieve: build.query<
        PublicRequestsRetrieveApiResponse,
        PublicRequestsRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/public/requests/${queryArg.id}/`,
        }),
        providesTags: ["public"],
      }),
      registryDocumentsRetrieve: build.query<
        RegistryDocumentsRetrieveApiResponse,
        RegistryDocumentsRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/documents/`,
          params: {
            event: queryArg.event,
            limit: queryArg.limit,
            offset: queryArg.offset,
            q: queryArg.q,
          },
        }),
        providesTags: ["registry"],
      }),
      registryDocumentsCreate: build.mutation<
        RegistryDocumentsCreateApiResponse,
        RegistryDocumentsCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/documents/`,
          method: "POST",
          body: queryArg.documentIssue,
        }),
        invalidatesTags: ["registry"],
      }),
      registryEventsList: build.query<
        RegistryEventsListApiResponse,
        RegistryEventsListApiArg
      >({
        query: () => ({ url: `/api/v1/registry/events/` }),
        providesTags: ["registry"],
      }),
      registryEventsCertsRetrieve: build.query<
        RegistryEventsCertsRetrieveApiResponse,
        RegistryEventsCertsRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/events/${queryArg.id}/certs/`,
        }),
        providesTags: ["registry"],
      }),
      registryIdentifiersIssueCreate: build.mutation<
        RegistryIdentifiersIssueCreateApiResponse,
        RegistryIdentifiersIssueCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/identifiers/issue/`,
          method: "POST",
          body: queryArg.issue,
        }),
        invalidatesTags: ["registry"],
      }),
      registryIdentifiersLookupCreate: build.mutation<
        RegistryIdentifiersLookupCreateApiResponse,
        RegistryIdentifiersLookupCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/identifiers/lookup/`,
          method: "POST",
          body: queryArg.lookup,
        }),
        invalidatesTags: ["registry"],
      }),
      registryImportsList: build.query<
        RegistryImportsListApiResponse,
        RegistryImportsListApiArg
      >({
        query: () => ({ url: `/api/v1/registry/imports/` }),
        providesTags: ["registry"],
      }),
      registryImportsCreate: build.mutation<
        RegistryImportsCreateApiResponse,
        RegistryImportsCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/imports/`,
          method: "POST",
          body: queryArg.importUpload,
        }),
        invalidatesTags: ["registry"],
      }),
      registryImportsRetrieve: build.query<
        RegistryImportsRetrieveApiResponse,
        RegistryImportsRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/imports/${queryArg.id}/`,
        }),
        providesTags: ["registry"],
      }),
      registryImportsApplyCreate: build.mutation<
        RegistryImportsApplyCreateApiResponse,
        RegistryImportsApplyCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/imports/${queryArg.id}/apply/`,
          method: "POST",
        }),
        invalidatesTags: ["registry"],
      }),
      registryImportsCancelCreate: build.mutation<
        RegistryImportsCancelCreateApiResponse,
        RegistryImportsCancelCreateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/imports/${queryArg.id}/cancel/`,
          method: "POST",
        }),
        invalidatesTags: ["registry"],
      }),
      registryParticipantsList: build.query<
        RegistryParticipantsListApiResponse,
        RegistryParticipantsListApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/participants/`,
          params: {
            event: queryArg.event,
            ids: queryArg.ids,
            limit: queryArg.limit,
            offset: queryArg.offset,
            q: queryArg.q,
            review: queryArg.review,
            school: queryArg.school,
          },
        }),
        providesTags: ["registry"],
      }),
      registryParticipantsRetrieve: build.query<
        RegistryParticipantsRetrieveApiResponse,
        RegistryParticipantsRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/participants/${queryArg.id}/`,
        }),
        providesTags: ["registry"],
      }),
      registryParticipantsPartialUpdate: build.mutation<
        RegistryParticipantsPartialUpdateApiResponse,
        RegistryParticipantsPartialUpdateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/participants/${queryArg.id}/`,
          method: "PATCH",
          body: queryArg.patchedParticipantUpdate,
        }),
        invalidatesTags: ["registry"],
      }),
      registryParticipantsDestroy: build.mutation<
        RegistryParticipantsDestroyApiResponse,
        RegistryParticipantsDestroyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/participants/${queryArg.id}/`,
          method: "DELETE",
        }),
        invalidatesTags: ["registry"],
      }),
      registryResultsList: build.query<
        RegistryResultsListApiResponse,
        RegistryResultsListApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/results/`,
          params: {
            event: queryArg.event,
          },
        }),
        providesTags: ["registry"],
      }),
      registryResultsXlsxRetrieve: build.query<
        RegistryResultsXlsxRetrieveApiResponse,
        RegistryResultsXlsxRetrieveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/registry/results/xlsx/`,
          params: {
            event: queryArg.event,
          },
        }),
        providesTags: ["registry"],
      }),
      usersRetrieve: build.query<UsersRetrieveApiResponse, UsersRetrieveApiArg>(
        {
          query: () => ({ url: `/api/v1/users/` }),
          providesTags: ["admin"],
        },
      ),
      usersCreate: build.mutation<UsersCreateApiResponse, UsersCreateApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/users/`,
          method: "POST",
          body: queryArg.userWrite,
        }),
        invalidatesTags: ["admin"],
      }),
      usersPartialUpdate: build.mutation<
        UsersPartialUpdateApiResponse,
        UsersPartialUpdateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/users/${queryArg.id}/`,
          method: "PATCH",
          body: queryArg.patchedUserWrite,
        }),
        invalidatesTags: ["admin"],
      }),
    }),
    overrideExisting: false,
  });
export { injectedRtkApi as api };
export type AuditRetrieveApiResponse = /** status 200  */ AuditPageRead;
export type AuditRetrieveApiArg = {
  /** Префикс действия: ids, import, user, api… */
  action?: string;
  limit?: number;
  offset?: number;
  /** Только действия с персональными данными */
  pdn?: boolean;
  /** Поиск по описанию, логину, id объекта */
  q?: string;
};
export type AuthCsrfRetrieveApiResponse = unknown;
export type AuthCsrfRetrieveApiArg = void;
export type AuthLoginCreateApiResponse = /** status 200  */ MeRead;
export type AuthLoginCreateApiArg = {
  login: Login;
};
export type AuthLogoutCreateApiResponse = unknown;
export type AuthLogoutCreateApiArg = void;
export type AuthMeRetrieveApiResponse = /** status 200  */ MeRead;
export type AuthMeRetrieveApiArg = void;
export type HealthRetrieveApiResponse = /** status 200  */ Health;
export type HealthRetrieveApiArg = void;
export type PlannerCatalogSectionsApiResponse =
  /** status 200  */ CatalogSection[];
export type PlannerCatalogSectionsApiArg = void;
export type PlannerCatalogListApiResponse = /** status 200  */ CatalogList;
export type PlannerCatalogListApiArg = {
  kind: "building" | "event" | "master_class" | "room" | "school" | "teacher";
  q?: string;
};
export type PlannerCatalogCreateApiResponse = /** status 201  */ CatalogSaved;
export type PlannerCatalogCreateApiArg = {
  kind: "building" | "event" | "master_class" | "room" | "school" | "teacher";
  catalogSave: CatalogSave;
};
export type PlannerCatalogItemApiResponse = /** status 200  */ CatalogItem;
export type PlannerCatalogItemApiArg = {
  id: number;
  kind: "building" | "event" | "master_class" | "room" | "school" | "teacher";
};
export type PlannerCatalogUpdateApiResponse = /** status 200  */ CatalogSaved;
export type PlannerCatalogUpdateApiArg = {
  id: number;
  kind: "building" | "event" | "master_class" | "room" | "school" | "teacher";
  catalogSave: CatalogSave;
};
export type PlannerCatalogDestroyApiResponse = unknown;
export type PlannerCatalogDestroyApiArg = {
  id: number;
  kind: "building" | "event" | "master_class" | "room" | "school" | "teacher";
};
export type PlannerCatalogNewRetrieveApiResponse =
  /** status 200  */ CatalogItem;
export type PlannerCatalogNewRetrieveApiArg = {
  kind: "building" | "event" | "master_class" | "room" | "school" | "teacher";
};
export type GetApiV1PlannerCertsTemplateByFmtApiResponse =
  /** status 200 Файл шаблона */ Blob;
export type GetApiV1PlannerCertsTemplateByFmtApiArg = {
  fmt: "csv" | "xlsx";
};
export type PlannerDistributeCreateApiResponse =
  /** status 200  */ DistributionReport;
export type PlannerDistributeCreateApiArg = void;
export type PlannerGridRetrieveApiResponse = /** status 200  */ Grid;
export type PlannerGridRetrieveApiArg = {
  /** По умолчанию — ближайший день с окнами аудиторий. */
  date?: string;
};
export type PlannerLessonsDestroyApiResponse = unknown;
export type PlannerLessonsDestroyApiArg = {
  id: number;
};
export type PlannerLessonsPlaceCreateApiResponse =
  /** status 200  */ CheckResult;
export type PlannerLessonsPlaceCreateApiArg = {
  id: number;
  place: Place;
};
export type PlannerLessonsTeacherCreateApiResponse =
  /** status 200  */ CheckResult;
export type PlannerLessonsTeacherCreateApiArg = {
  id: number;
  teacherChange: TeacherChange;
};
export type PlannerLessonsToggleRepeatCreateApiResponse =
  /** status 200  */ Message;
export type PlannerLessonsToggleRepeatCreateApiArg = {
  id: number;
};
export type PlannerLessonsUnplaceCreateApiResponse = /** status 200  */ Message;
export type PlannerLessonsUnplaceCreateApiArg = {
  id: number;
};
export type PlannerOverviewRetrieveApiResponse = /** status 200  */ Overview;
export type PlannerOverviewRetrieveApiArg = void;
export type PlannerReportsRetrieveApiResponse = /** status 200  */ Report;
export type PlannerReportsRetrieveApiArg = {
  /** Для kind=day; по умолчанию сегодня. */
  date?: string;
  /** Для school и teacher. */
  from?: string;
  kind: "day" | "school" | "teacher";
  school?: number;
  teacher?: number;
  /** Для school и teacher. */
  to?: string;
};
export type PlannerReportsXlsxRetrieveApiResponse = unknown;
export type PlannerReportsXlsxRetrieveApiArg = {
  /** Для kind=day; по умолчанию сегодня. */
  date?: string;
  /** Для school и teacher. */
  from?: string;
  kind: "day" | "school" | "teacher";
  school?: number;
  teacher?: number;
  /** Для school и teacher. */
  to?: string;
};
export type PlannerRequestFormRetrieveApiResponse =
  /** status 200  */ RequestFormOptions;
export type PlannerRequestFormRetrieveApiArg = void;
export type PlannerRequestsListApiResponse = /** status 200  */ RequestList;
export type PlannerRequestsListApiArg = {
  /** Школа, контактное лицо или номер заявки. */
  q?: string;
  /** По умолчанию new. */
  status?: "accepted" | "all" | "new" | "rejected";
};
export type PlannerRequestsCreateApiResponse = /** status 201  */ RequestDetail;
export type PlannerRequestsCreateApiArg = {
  requestCreate: RequestCreate;
};
export type PlannerRequestRetrieveApiResponse =
  /** status 200  */ RequestDetail;
export type PlannerRequestRetrieveApiArg = {
  id: number;
};
export type PlannerRequestsPartialUpdateApiResponse =
  /** status 200  */ RequestDetail;
export type PlannerRequestsPartialUpdateApiArg = {
  id: number;
  patchedRequestUpdate: PatchedRequestUpdate;
};
export type PlannerRequestsAcceptCreateApiResponse =
  /** status 200  */ RequestDetail;
export type PlannerRequestsAcceptCreateApiArg = {
  id: number;
  accept: Accept;
};
export type PlannerRequestsDistributeCreateApiResponse =
  /** status 200  */ RequestDetail;
export type PlannerRequestsDistributeCreateApiArg = {
  id: number;
};
export type PlannerRequestsLessonsCreateApiResponse =
  /** status 200  */ RequestDetail;
export type PlannerRequestsLessonsCreateApiArg = {
  id: number;
  addLesson: AddLesson;
};
export type PlannerRequestsRejectCreateApiResponse =
  /** status 200  */ RequestDetail;
export type PlannerRequestsRejectCreateApiArg = {
  id: number;
};
export type PlannerSettingsRetrieveApiResponse = /** status 200  */ Settings;
export type PlannerSettingsRetrieveApiArg = void;
export type PlannerSettingsUpdateApiResponse = /** status 200  */ Settings;
export type PlannerSettingsUpdateApiArg = {
  settingsUpdate: SettingsUpdate;
};
export type PlannerWindowsCreateApiResponse = /** status 200  */ WindowResult;
export type PlannerWindowsCreateApiArg = {
  window: Window;
};
export type PublicRequestFormRetrieveApiResponse =
  /** status 200  */ RequestFormOptions;
export type PublicRequestFormRetrieveApiArg = void;
export type PublicRequestsCreateApiResponse = /** status 201  */ RequestSummary;
export type PublicRequestsCreateApiArg = {
  requestCreate: RequestCreate;
};
export type PublicRequestsRetrieveApiResponse =
  /** status 200  */ RequestSummary;
export type PublicRequestsRetrieveApiArg = {
  id: number;
};
export type RegistryDocumentsRetrieveApiResponse =
  /** status 200  */ DocumentPageRead;
export type RegistryDocumentsRetrieveApiArg = {
  event?: number;
  limit?: number;
  offset?: number;
  /** Номер документа или ФИО */
  q?: string;
};
export type RegistryDocumentsCreateApiResponse =
  /** status 201  */ IssuedNumber[];
export type RegistryDocumentsCreateApiArg = {
  documentIssue: DocumentIssue;
};
export type RegistryEventsListApiResponse = /** status 200  */ EventSummary[];
export type RegistryEventsListApiArg = void;
export type RegistryEventsCertsRetrieveApiResponse =
  /** status 200  */ CertsSource;
export type RegistryEventsCertsRetrieveApiArg = {
  id: number;
};
export type RegistryIdentifiersIssueCreateApiResponse =
  /** status 200  */ IssueResult;
export type RegistryIdentifiersIssueCreateApiArg = {
  issue: Issue;
};
export type RegistryIdentifiersLookupCreateApiResponse =
  /** status 200  */ LookupResult;
export type RegistryIdentifiersLookupCreateApiArg = {
  lookup: Lookup;
};
export type RegistryImportsListApiResponse =
  /** status 200  */ ImportBatchRead[];
export type RegistryImportsListApiArg = void;
export type RegistryImportsCreateApiResponse =
  /** status 201  */ ImportPreviewRead;
export type RegistryImportsCreateApiArg = {
  importUpload: ImportUpload;
};
export type RegistryImportsRetrieveApiResponse =
  /** status 200  */ ImportPreviewRead;
export type RegistryImportsRetrieveApiArg = {
  id: number;
};
export type RegistryImportsApplyCreateApiResponse =
  /** status 200  */ ImportApplied;
export type RegistryImportsApplyCreateApiArg = {
  id: number;
};
export type RegistryImportsCancelCreateApiResponse = unknown;
export type RegistryImportsCancelCreateApiArg = {
  id: number;
};
export type RegistryParticipantsListApiResponse =
  /** status 200  */ ParticipantPageRead;
export type RegistryParticipantsListApiArg = {
  event?: number;
  /** missing — без ID, issued — с ID */
  ids?: string;
  limit?: number;
  offset?: number;
  /** Поиск по ФИО, логину или коду */
  q?: string;
  /** Только отмеченные для проверки */
  review?: boolean;
  school?: number;
};
export type RegistryParticipantsRetrieveApiResponse =
  /** status 200  */ ParticipantDetailRead;
export type RegistryParticipantsRetrieveApiArg = {
  id: number;
};
export type RegistryParticipantsPartialUpdateApiResponse =
  /** status 200  */ ParticipantDetailRead;
export type RegistryParticipantsPartialUpdateApiArg = {
  id: number;
  patchedParticipantUpdate: PatchedParticipantUpdate;
};
export type RegistryParticipantsDestroyApiResponse = unknown;
export type RegistryParticipantsDestroyApiArg = {
  id: number;
};
export type RegistryResultsListApiResponse = /** status 200  */ ResultRow[];
export type RegistryResultsListApiArg = {
  event?: number;
};
export type RegistryResultsXlsxRetrieveApiResponse = unknown;
export type RegistryResultsXlsxRetrieveApiArg = {
  event?: number;
};
export type UsersRetrieveApiResponse = /** status 200  */ UsersPayload;
export type UsersRetrieveApiArg = void;
export type UsersCreateApiResponse = /** status 201  */ User;
export type UsersCreateApiArg = {
  userWrite: UserWriteWrite;
};
export type UsersPartialUpdateApiResponse = /** status 200  */ User;
export type UsersPartialUpdateApiArg = {
  id: number;
  patchedUserWrite: PatchedUserWriteWrite;
};
export type AuditEntry = {
  username?: string;
  action: string;
  summary: string;
  object_type?: string;
  object_id?: string;
  data?: any;
  ip?: string | null;
  pdn?: boolean;
};
export type AuditEntryRead = {
  id: number;
  created_at: string;
  username?: string;
  action: string;
  summary: string;
  object_type?: string;
  object_id?: string;
  data?: any;
  ip?: string | null;
  pdn?: boolean;
};
export type AuditPage = {
  count: number;
  results: AuditEntry[];
};
export type AuditPageRead = {
  count: number;
  results: AuditEntryRead[];
};
export type Me = {
  id: number;
  username: string;
};
export type MeRead = {
  id: number;
  username: string;
  full_name: string;
  roles: string[];
};
export type LoginError = {
  detail: string;
};
export type Login = {
  username: string;
  password: string;
};
export type Health = {
  status: string;
};
export type CatalogSection = {
  kind: string;
  title: string;
  count: number;
};
export type CatalogRow = {
  id: number;
  cells: string[];
};
export type CatalogList = {
  kind: string;
  title: string;
  headers: string[];
  rows: CatalogRow[];
};
export type CatalogSaved = {
  id: number;
  label: string;
};
export type FieldErrors = {
  fields: {
    [key: string]: string[];
  };
  non_field: string[];
};
export type RowErrors = {
  rows: {
    [key: string]: string[];
  }[];
  non_form: string[];
};
export type ValidationError = {
  detail: string;
  form: FieldErrors;
  inline?: RowErrors;
};
export type CatalogSave = {
  values: {
    [key: string]: any;
  };
  inline?: {
    [key: string]: any;
  }[];
};
export type TypeEnum =
  | "text"
  | "textarea"
  | "email"
  | "number"
  | "date"
  | "time"
  | "checkbox"
  | "select"
  | "multiselect";
export type Choice = {
  value: string;
  label: string;
};
export type FormField = {
  name: string;
  label: string;
  type: TypeEnum;
  required: boolean;
  help: string;
  choices: Choice[];
  empty_label: string;
};
export type CatalogInline = {
  title: string;
  fields: FormField[];
  rows: {
    [key: string]: any;
  }[];
};
export type CatalogItem = {
  kind: string;
  /** Название справочника. */
  title: string;
  id: number | null;
  /** Как запись называется в интерфейсе; пусто для новой. */
  label: string;
  fields: FormField[];
  values: {
    [key: string]: any;
  };
  /** Окна аудитории или классы школы; null — у новой записи. */
  inline: CatalogInline | null;
};
export type Detail = {
  detail: string;
};
export type DistributionReport = {
  assigned: number;
  conflicts: number;
  repeats: number;
};
export type GridWindow = {
  id: number;
  time_from: string;
  time_to: string;
};
export type GridRoom = {
  id: number;
  label: string;
  site: string;
  capacity: number;
  pc: number;
  windows: GridWindow[];
};
export type LessonStatusEnum = "pending" | "assigned" | "conflict" | "repeat";
export type Lesson = {
  id: number;
  title: string;
  duration: number;
  school: string;
  classes: string;
  participants: number;
  request_id: number;
  teacher_id: number | null;
  teacher: string;
  room_id: number | null;
  room: string;
  site: string;
  start: string | null;
  end: string | null;
  date: string | null;
  status: LessonStatusEnum;
  status_display: string;
  reason: string;
  is_manual: boolean;
  needs_pc: boolean;
  days: string[];
  /** Повтор мастер-класса для этой школы разрешён вручную. */
  allow_repeat: boolean;
};
export type TeacherOption = {
  id: number;
  name: string;
};
export type Grid = {
  date: string;
  prev: string;
  next: string;
  window_dates: string[];
  grid_step_min: number;
  rooms: GridRoom[];
  lessons: Lesson[];
  unplaced: Lesson[];
  teachers: TeacherOption[];
};
export type CheckResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  lesson?: Lesson;
};
export type Place = {
  date: string;
  room_id: number;
  /** HH:MM */
  start: string;
  teacher_id?: number | null;
  force?: boolean;
};
export type TeacherChange = {
  teacher_id: number | null;
};
export type Message = {
  detail: string;
};
export type Overview = {
  /** Ближайший день с занятиями или окнами, начиная с сегодня. */
  date: string;
  new_requests: number;
  problems: number;
  lessons_on_date: number;
  rooms_on_date: number;
  unplaced: number;
  attention: Lesson[];
  upcoming: Lesson[];
};
export type Report = {
  kind: string;
  title: string;
  columns: string[];
  rows: string[][];
  schools: Choice[];
  teachers: Choice[];
};
export type FormEvent = {
  id: number;
  title: string;
  date: string;
  time_from: string;
  time_to: string;
  master_class_ids: number[];
};
export type FormMasterClass = {
  id: number;
  title: string;
  duration_min: number;
};
export type FormSchool = {
  id: number;
  name: string;
  classes: string[];
};
export type RequestFormOptions = {
  events: FormEvent[];
  master_classes: FormMasterClass[];
  schools: FormSchool[];
  sites: Choice[];
};
export type RequestTab = {
  key: string;
  label: string;
  count: number;
};
export type RequestStatusEnum = "new" | "accepted" | "rejected";
export type RequestListItem = {
  id: number;
  created_at: string;
  school: string;
  classes: string;
  event: string;
  participants: number;
  days: string[];
  status: RequestStatusEnum;
  status_display: string;
  source: string;
  lessons_total: number;
  lessons_assigned: number;
  lessons_problem: number;
};
export type RequestList = {
  tabs: RequestTab[];
  results: RequestListItem[];
};
export type RequestDay = {
  id?: number;
  date: string;
  time_from: string;
  time_to: string;
};
export type RequestDetail = {
  id: number;
  created_at: string;
  status: RequestStatusEnum;
  status_display: string;
  source: string;
  source_display: string;
  school: string;
  school_id: number | null;
  classes: string;
  event: string;
  event_id: number | null;
  is_distributed: boolean;
  /** Повтор разрешён на всю заявку — тогда по занятиям не переключается. */
  allow_repeat: boolean;
  days: RequestDay[];
  lessons: Lesson[];
  edit_fields: FormField[];
  edit_values: {
    [key: string]: any;
  };
  accept_school_id: string;
  schools: Choice[];
  addable_master_classes: Choice[];
};
export type RequestCreateKindEnum = "event" | "master_classes";
export type RequestDayInput = {
  date: string;
  time_from: string;
  time_to: string;
};
export type RequestCreate = {
  kind: RequestCreateKindEnum;
  event?: number | null;
  event_master_classes?: number[];
  master_classes?: number[];
  school?: number | null;
  school_name?: string;
  classes_text: string;
  participants: number | null;
  site?: string;
  contact_name: string;
  contact_position: string;
  phone: string;
  email?: string;
  comment?: string;
  consent?: boolean;
  /** Только для сотрудников. */
  accept_now?: boolean;
  days?: RequestDayInput[];
};
export type PatchedRequestUpdate = {
  values?: {
    [key: string]: any;
  };
  days?: RequestDay[];
};
export type Accept = {
  school_id?: number | null;
};
export type AddLesson = {
  master_class_id: number;
};
export type Settings = {
  fields: FormField[];
  values: {
    [key: string]: any;
  };
};
export type SettingsUpdate = {
  values: {
    [key: string]: any;
  };
};
export type WindowResult = {
  /** Сколько занятий перестали помещаться и получили «конфликт». */
  released: number;
};
export type Window = {
  id?: number | null;
  room_id?: number;
  date?: string;
  /** HH:MM */
  time_from?: string;
  /** HH:MM */
  time_to?: string;
  delete?: boolean;
};
export type RequestSummary = {
  id: number;
  event: string;
  school: string;
  classes: string;
  participants: number;
  site: string;
  days: string[];
  master_classes: string[];
  email: string;
};
export type DocumentKindEnum = "winner" | "prizer" | "part";
export type Document = {
  number?: string;
  participant: number;
  participant_name: string;
  school: string;
  kind: DocumentKindEnum;
  kind_label: string;
  template?: string;
  award?: string;
};
export type DocumentRead = {
  id: number;
  number?: string;
  participant: number;
  participant_name: string;
  school: string;
  event: {
    [key: string]: any;
  } | null;
  kind: DocumentKindEnum;
  kind_label: string;
  template?: string;
  award?: string;
  issued_at: string;
  issued_by: string;
};
export type DocumentPage = {
  count: number;
  results: Document[];
};
export type DocumentPageRead = {
  count: number;
  results: DocumentRead[];
};
export type IssuedNumber = {
  participant_id: number;
  number: string;
};
export type DocumentItem = {
  participant_id: number;
  kind: DocumentKindEnum;
  template?: string;
  award?: string;
};
export type DocumentIssue = {
  event_id?: number | null;
  items: DocumentItem[];
};
export type EventSummary = {
  id: number;
  title: string;
  date: string;
  participants: number;
  with_ids: number;
  documents: number;
};
export type EventRef = {
  id: number;
  title: string;
  date: string;
};
export type CertsSource = {
  event: EventRef;
  /** Таблица в формате модуля дипломов: заголовок + строки. */
  rows: string[][];
  /** id участника для каждой строки данных. */
  participant_ids: number[];
};
export type IssueResult = {
  issued: number;
  total: number;
};
export type Issue = {
  participant_ids?: number[];
  event_id?: number;
  /** Выдать всем, у кого ещё нет ID. */
  all_missing?: boolean;
};
export type LookupResult = {
  id: number;
  full_name: string;
  school: string;
  school_class: string;
  birth_date: string | null;
  login: string;
  code: string;
};
export type Lookup = {
  /** Обезличенный код ES-XXXXX или логин. */
  value: string;
  /** Зачем нужен ФИО — пишется в журнал. */
  reason: string;
};
export type ImportBatchStatusEnum = "preview" | "applied" | "cancelled";
export type ImportBatch = {
  file_name: string;
  status?: ImportBatchStatusEnum;
  stats?: any;
  applied_at?: string | null;
};
export type ImportBatchRead = {
  id: number;
  file_name: string;
  created_at: string;
  created_by: string;
  status?: ImportBatchStatusEnum;
  event: {
    [key: string]: any;
  } | null;
  stats?: any;
  applied_at?: string | null;
};
export type ImportStats = {
  total: number;
  new: number;
  existing: number;
  review: number;
  duplicate: number;
  error: number;
  new_schools: number;
};
export type ImportRowStatusEnum =
  "new" | "existing" | "review" | "duplicate" | "error";
export type ImportRow = {
  row: number;
  last_name: string;
  first_name: string;
  middle_name: string;
  school: string;
  school_class: string;
  school_class_raw: string;
  birth_date: string | null;
  team: string;
  theme: string;
  award: string;
  score: string;
  mentor: string;
  status: ImportRowStatusEnum;
  message: string;
  participant_id: number | null;
  school_new: boolean;
};
export type ImportPreview = {
  batch: ImportBatch;
  columns: string[];
  stats: ImportStats;
  rows: ImportRow[];
};
export type ImportPreviewRead = {
  batch: ImportBatchRead;
  columns: string[];
  stats: ImportStats;
  rows: ImportRow[];
};
export type ImportUpload = {
  file: string;
  event_id?: number | null;
};
export type ImportApplied = {
  created: number;
  updated: number;
  review: number;
  participations: number;
  skipped: number;
  schools_created: number;
};
export type Participant = {
  last_name: string;
  first_name: string;
  middle_name?: string;
  school_class?: string;
  birth_date?: string | null;
  login?: string | null;
  code?: string | null;
  ids_issued_at?: string | null;
  needs_review?: boolean;
  review_note?: string;
};
export type ParticipantRead = {
  id: number;
  last_name: string;
  first_name: string;
  middle_name?: string;
  full_name: string;
  school: {
    [key: string]: any;
  };
  school_class?: string;
  birth_date?: string | null;
  login?: string | null;
  code?: string | null;
  ids_issued_at?: string | null;
  needs_review?: boolean;
  review_note?: string;
  events: number;
  documents: number;
  created_at: string;
};
export type ParticipantPage = {
  count: number;
  results: Participant[];
};
export type ParticipantPageRead = {
  count: number;
  results: ParticipantRead[];
};
export type ParticipantDetail = {
  last_name: string;
  first_name: string;
  middle_name?: string;
  school_class?: string;
  birth_date?: string | null;
  login?: string | null;
  code?: string | null;
  ids_issued_at?: string | null;
  needs_review?: boolean;
  review_note?: string;
};
export type Participation = {
  team?: string;
  theme?: string;
  award?: string;
  score?: string;
  mentor?: string;
};
export type ParticipationRead = {
  id: number;
  event: {
    [key: string]: any;
  };
  team?: string;
  theme?: string;
  award?: string;
  score?: string;
  mentor?: string;
};
export type ParticipantDetailRead = {
  id: number;
  last_name: string;
  first_name: string;
  middle_name?: string;
  full_name: string;
  school: {
    [key: string]: any;
  };
  school_class?: string;
  birth_date?: string | null;
  login?: string | null;
  code?: string | null;
  ids_issued_at?: string | null;
  needs_review?: boolean;
  review_note?: string;
  events: number;
  documents: number;
  created_at: string;
  participations: ParticipationRead[];
  issued_documents: DocumentRead[];
};
export type PatchedParticipantUpdate = {
  last_name?: string;
  first_name?: string;
  middle_name?: string;
  school_id?: number;
  school_class?: string;
  birth_date?: string | null;
  /** false — оператор проверил строку, отметка снимается. */
  needs_review?: boolean;
};
export type ResultRow = {
  code: string;
  school: string;
  school_class: string;
  event: string;
  event_date: string;
  team: string;
  theme: string;
  award: string;
  score: string;
};
export type RolesEnum = "admin" | "operator" | "pdn_officer" | "viewer";
export type User = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  roles: RolesEnum[];
  is_active: boolean;
  is_superuser: boolean;
  last_login: string | null;
};
export type Role = {
  code: string;
  title: string;
};
export type UsersPayload = {
  users: User[];
  roles: Role[];
};
export type UserWrite = {
  username?: string;
  first_name?: string;
  last_name?: string;
  roles?: RolesEnum[];
  is_active?: boolean;
};
export type UserWriteWrite = {
  username?: string;
  first_name?: string;
  last_name?: string;
  password?: string;
  roles?: RolesEnum[];
  is_active?: boolean;
};
export type PatchedUserWrite = {
  username?: string;
  first_name?: string;
  last_name?: string;
  roles?: RolesEnum[];
  is_active?: boolean;
};
export type PatchedUserWriteWrite = {
  username?: string;
  first_name?: string;
  last_name?: string;
  password?: string;
  roles?: RolesEnum[];
  is_active?: boolean;
};
export const {
  useAuditRetrieveQuery,
  useAuthCsrfRetrieveQuery,
  useAuthLoginCreateMutation,
  useAuthLogoutCreateMutation,
  useAuthMeRetrieveQuery,
  useHealthRetrieveQuery,
  usePlannerCatalogSectionsQuery,
  usePlannerCatalogListQuery,
  usePlannerCatalogCreateMutation,
  usePlannerCatalogItemQuery,
  usePlannerCatalogUpdateMutation,
  usePlannerCatalogDestroyMutation,
  usePlannerCatalogNewRetrieveQuery,
  useGetApiV1PlannerCertsTemplateByFmtQuery,
  usePlannerDistributeCreateMutation,
  usePlannerGridRetrieveQuery,
  usePlannerLessonsDestroyMutation,
  usePlannerLessonsPlaceCreateMutation,
  usePlannerLessonsTeacherCreateMutation,
  usePlannerLessonsToggleRepeatCreateMutation,
  usePlannerLessonsUnplaceCreateMutation,
  usePlannerOverviewRetrieveQuery,
  usePlannerReportsRetrieveQuery,
  usePlannerReportsXlsxRetrieveQuery,
  usePlannerRequestFormRetrieveQuery,
  usePlannerRequestsListQuery,
  usePlannerRequestsCreateMutation,
  usePlannerRequestRetrieveQuery,
  usePlannerRequestsPartialUpdateMutation,
  usePlannerRequestsAcceptCreateMutation,
  usePlannerRequestsDistributeCreateMutation,
  usePlannerRequestsLessonsCreateMutation,
  usePlannerRequestsRejectCreateMutation,
  usePlannerSettingsRetrieveQuery,
  usePlannerSettingsUpdateMutation,
  usePlannerWindowsCreateMutation,
  usePublicRequestFormRetrieveQuery,
  usePublicRequestsCreateMutation,
  usePublicRequestsRetrieveQuery,
  useRegistryDocumentsRetrieveQuery,
  useRegistryDocumentsCreateMutation,
  useRegistryEventsListQuery,
  useRegistryEventsCertsRetrieveQuery,
  useRegistryIdentifiersIssueCreateMutation,
  useRegistryIdentifiersLookupCreateMutation,
  useRegistryImportsListQuery,
  useRegistryImportsCreateMutation,
  useRegistryImportsRetrieveQuery,
  useRegistryImportsApplyCreateMutation,
  useRegistryImportsCancelCreateMutation,
  useRegistryParticipantsListQuery,
  useRegistryParticipantsRetrieveQuery,
  useRegistryParticipantsPartialUpdateMutation,
  useRegistryParticipantsDestroyMutation,
  useRegistryResultsListQuery,
  useRegistryResultsXlsxRetrieveQuery,
  useUsersRetrieveQuery,
  useUsersCreateMutation,
  useUsersPartialUpdateMutation,
} = injectedRtkApi;
