package identity

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

// RequiredSchema lists the tables and columns the identity queries read.
// Readiness fails unless the database matches, whatever its version says.
// Columns scanned into non-pointer Go values must be NOT NULL in the
// catalog. Keep it in step with store/queries.sql and the migrations.
var RequiredSchema = []database.TableRequirement{
	{
		Name: "members",
		Columns: map[string]database.Column{
			"id":                    {Type: "uuid", NotNull: true},
			"handle":                {Type: "text", NotNull: true},
			"handle_normalized":     {Type: "text", NotNull: true},
			"display_name":          {Type: "text", NotNull: true},
			"status":                {Type: "text", NotNull: true},
			"created_at":            {Type: "timestamp with time zone", NotNull: true},
			"email_normalized":      {Type: "text"},
			"visibility":            {Type: "text", NotNull: true},
			"statistics_visibility": {Type: "text", NotNull: true},
			"age_confirmed_at":      {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "auth_identities",
		Columns: map[string]database.Column{
			"id":                 {Type: "uuid", NotNull: true},
			"member_id":          {Type: "uuid", NotNull: true},
			"issuer":             {Type: "text", NotNull: true},
			"subject":            {Type: "text", NotNull: true},
			"provider":           {Type: "text", NotNull: true},
			"email_normalized":   {Type: "text", NotNull: true},
			"credential_version": {Type: "text", NotNull: true},
			"linked_at":          {Type: "timestamp with time zone", NotNull: true},
			"revoked_at":         {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "auth_transactions",
		Columns: map[string]database.Column{
			"id":               {Type: "uuid", NotNull: true},
			"binding_digest":   {Type: "bytea", NotNull: true},
			"state":            {Type: "text", NotNull: true},
			"return_to":        {Type: "text", NotNull: true},
			"proof_issuer":     {Type: "text"},
			"proof_subject":    {Type: "text"},
			"proof_provider":   {Type: "text"},
			"proof_email":      {Type: "text"},
			"proof_auth_time":  {Type: "timestamp with time zone"},
			"proof_credential": {Type: "text"},
			"member_id":        {Type: "uuid"},
			"created_at":       {Type: "timestamp with time zone", NotNull: true},
			"expires_at":       {Type: "timestamp with time zone", NotNull: true},
			"completed_at":     {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "auth_proof_uses",
		Columns: map[string]database.Column{
			"issuer":         {Type: "text", NotNull: true},
			"subject":        {Type: "text", NotNull: true},
			"provider":       {Type: "text", NotNull: true},
			"auth_time":      {Type: "timestamp with time zone", NotNull: true},
			"transaction_id": {Type: "uuid", NotNull: true},
			"expires_at":     {Type: "timestamp with time zone", NotNull: true},
		},
	},
	{
		Name: "auth_challenges",
		Columns: map[string]database.Column{
			"id":              {Type: "uuid", NotNull: true},
			"transaction_id":  {Type: "uuid", NotNull: true},
			"member_id":       {Type: "uuid"},
			"purpose":         {Type: "text", NotNull: true},
			"mac":             {Type: "bytea", NotNull: true},
			"key_version":     {Type: "text", NotNull: true},
			"issued_at":       {Type: "timestamp with time zone", NotNull: true},
			"expires_at":      {Type: "timestamp with time zone", NotNull: true},
			"failed_attempts": {Type: "integer", NotNull: true},
			"consumed_at":     {Type: "timestamp with time zone"},
			"superseded_at":   {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "auth_rate_events",
		Columns: map[string]database.Column{
			"id":          {Type: "bigint", NotNull: true},
			"action":      {Type: "text", NotNull: true},
			"key_digest":  {Type: "bytea", NotNull: true},
			"occurred_at": {Type: "timestamp with time zone", NotNull: true},
		},
	},
	{
		Name: "session_families",
		Columns: map[string]database.Column{
			"id":                  {Type: "uuid", NotNull: true},
			"member_id":           {Type: "uuid", NotNull: true},
			"identity_id":         {Type: "uuid", NotNull: true},
			"credential_version":  {Type: "text", NotNull: true},
			"authenticated_at":    {Type: "timestamp with time zone", NotNull: true},
			"created_at":          {Type: "timestamp with time zone", NotNull: true},
			"absolute_expires_at": {Type: "timestamp with time zone", NotNull: true},
			"rotation_counter":    {Type: "integer", NotNull: true},
			"revoked_at":          {Type: "timestamp with time zone"},
			"revoke_reason":       {Type: "text"},
		},
	},
	{
		Name: "session_access_secrets",
		Columns: map[string]database.Column{
			"digest":     {Type: "bytea", NotNull: true},
			"family_id":  {Type: "uuid", NotNull: true},
			"created_at": {Type: "timestamp with time zone", NotNull: true},
			"expires_at": {Type: "timestamp with time zone", NotNull: true},
			"revoked_at": {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "session_refresh_secrets",
		Columns: map[string]database.Column{
			"digest":     {Type: "bytea", NotNull: true},
			"family_id":  {Type: "uuid", NotNull: true},
			"generation": {Type: "integer", NotNull: true},
			"created_at": {Type: "timestamp with time zone", NotNull: true},
			"used_at":    {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "offline_nonces",
		Columns: map[string]database.Column{
			"digest":     {Type: "bytea", NotNull: true},
			"member_id":  {Type: "uuid", NotNull: true},
			"family_id":  {Type: "uuid", NotNull: true},
			"expires_at": {Type: "timestamp with time zone", NotNull: true},
			"used_at":    {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "offline_installations",
		Columns: map[string]database.Column{
			"id":             {Type: "uuid", NotNull: true},
			"member_id":      {Type: "uuid", NotNull: true},
			"family_id":      {Type: "uuid", NotNull: true},
			"key_thumbprint": {Type: "text", NotNull: true},
			"enrolled_at":    {Type: "timestamp with time zone", NotNull: true},
			"last_grant_at":  {Type: "timestamp with time zone", NotNull: true},
			"revoked_at":     {Type: "timestamp with time zone"},
		},
	},
}
