mod cloud_manage_tests {
    use super::*;
    use crate::chatgpt_service::cloud_manage::{CloudConfigDeleteRequest, CloudConfigUpdateRequest, CloudPersonalSecretsRequest};

    #[tokio::test]
    async fn cloud_delete_config_sends_delete_without_body_and_handles_204() {
        let transport = FakeTransport::new(&[204]);
        transport.responses.lock().unwrap()[0].body.clear();
        let req: CloudConfigDeleteRequest = serde_json::from_value(json!({
            "requestId": "del-1",
            "expectedIdentity": identity(),
            "configId": "cfg_123"
        })).unwrap();
        let res = ChatgptService::default()
            .cloud_delete_config_with(req, cloud_profile(), share_rpc, &transport)
            .await
            .unwrap();
        assert_eq!(res.body["ok"], true);
        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 1);
        assert_eq!(calls[0].method, HttpMethod::Delete);
        assert_eq!(
            calls[0].url,
            "https://codex-cloud-backend.chatgpt.com/v1/environment-configs/cfg_123"
        );
        assert!(calls[0].body.is_empty());
        assert!(!calls[0].headers.contains_key("Content-Type"));
    }

    #[tokio::test]
    async fn cloud_update_config_patches_draft_and_metadata_then_reads_detail() {
        let transport = FakeTransport::new(&[200, 200, 200]);
        {
            let mut responses = transport.responses.lock().unwrap();
            responses[0].body = serde_json::to_vec(&json!({"id": "cfg_1"})).unwrap();
            responses[1].body = serde_json::to_vec(&json!({"id": "cfg_1", "name": "Renamed"})).unwrap();
            responses[2].body = serde_json::to_vec(&json!({"id": "cfg_1", "name": "Renamed", "status": "ready"})).unwrap();
        }
        let req: CloudConfigUpdateRequest = serde_json::from_value(json!({
            "requestId": "upd-1",
            "expectedIdentity": identity(),
            "configId": "cfg_1",
            "baseVersionId": "ver_1",
            "name": "Renamed",
            "description": "Updated desc",
            "shareSettings": "private",
            "cwd": "/workspace",
            "installScript": "npm ci",
            "networkPolicy": {"type": "disabled"}
        })).unwrap();
        let res = ChatgptService::default()
            .cloud_update_config_with(req, cloud_profile(), share_rpc, &transport)
            .await
            .unwrap();
        assert_eq!(res.body["name"], "Renamed");
        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 3);
        assert_eq!(calls[0].method, HttpMethod::Patch);
        assert_eq!(calls[0].url, "https://codex-cloud-backend.chatgpt.com/v1/environment-configs/cfg_1/draft");
        assert_eq!(calls[1].method, HttpMethod::Patch);
        assert_eq!(calls[1].url, "https://codex-cloud-backend.chatgpt.com/v1/environment-configs/cfg_1");
        assert_eq!(calls[2].method, HttpMethod::Get);
        assert_eq!(calls[2].url, "https://codex-cloud-backend.chatgpt.com/v1/environment-configs/cfg_1");
    }

    #[tokio::test]
    async fn personal_secrets_list_read_upsert_and_delete_follow_official_26_1120_routes() {
        let transport = FakeTransport::new(&[200, 200, 200, 200]);
        {
            let mut responses = transport.responses.lock().unwrap();
            responses[0].body = serde_json::to_vec(&json!({"secrets": [], "next_cursor": null})).unwrap();
            responses[1].body = serde_json::to_vec(&json!({"value": "hello"})).unwrap();
            responses[2].body = serde_json::to_vec(&json!({"secrets": [{"id": "assec_1", "name": "MY_VAR", "env_var": "MY_VAR"}]})).unwrap();
            responses[3].body = serde_json::to_vec(&json!({"secrets": [{"id": "assec_1", "name": "MY_VAR"}]})).unwrap();
        }
        let service = ChatgptService::default();
        let list_req: CloudPersonalSecretsRequest = serde_json::from_value(json!({
            "requestId": "ps-list",
            "expectedIdentity": identity(),
            "operation": "list",
            "namespace": "not_sensitive",
            "cursor": "cur_1"
        })).unwrap();
        service.cloud_personal_secrets_with(list_req, cloud_profile(), share_rpc, &transport).await.unwrap();

        let read_req: CloudPersonalSecretsRequest = serde_json::from_value(json!({
            "requestId": "ps-read",
            "expectedIdentity": identity(),
            "operation": "read_value",
            "id": "assec_1"
        })).unwrap();
        service.cloud_personal_secrets_with(read_req, cloud_profile(), share_rpc, &transport).await.unwrap();

        let upsert_req: CloudPersonalSecretsRequest = serde_json::from_value(json!({
            "requestId": "ps-upsert",
            "expectedIdentity": identity(),
            "operation": "upsert",
            "namespace": "not_sensitive",
            "secrets": [{
                "name": "MY_VAR",
                "env_var": "MY_VAR",
                "value": "hello",
                "target": {"type": "all_environment_configs"}
            }]
        })).unwrap();
        service.cloud_personal_secrets_with(upsert_req, cloud_profile(), share_rpc, &transport).await.unwrap();

        let delete_req: CloudPersonalSecretsRequest = serde_json::from_value(json!({
            "requestId": "ps-del",
            "expectedIdentity": identity(),
            "operation": "delete",
            "namespace": "not_sensitive",
            "ids": ["assec_1"]
        })).unwrap();
        service.cloud_personal_secrets_with(delete_req, cloud_profile(), share_rpc, &transport).await.unwrap();

        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 4);
        assert_eq!(calls[0].method, HttpMethod::Get);
        assert_eq!(
            calls[0].url,
            "https://codex-cloud-backend.chatgpt.com/v1/personal-secrets?cursor=cur_1&namespace=not_sensitive"
        );
        assert_eq!(calls[1].method, HttpMethod::Get);
        assert_eq!(
            calls[1].url,
            "https://codex-cloud-backend.chatgpt.com/v1/personal-environment-variables/assec_1/value"
        );
        assert_eq!(calls[2].method, HttpMethod::Post);
        assert_eq!(calls[2].url, "https://codex-cloud-backend.chatgpt.com/v1/personal-secrets");
        assert_eq!(calls[3].method, HttpMethod::Delete);
        assert_eq!(calls[3].url, "https://codex-cloud-backend.chatgpt.com/v1/personal-secrets");
        assert_eq!(
            serde_json::from_slice::<Value>(&calls[3].body).unwrap(),
            json!({"namespace": "not_sensitive", "ids": ["assec_1"]})
        );
        assert!(curl_config(&calls[3]).is_ok());
    }
}
